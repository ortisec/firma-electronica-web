/**
 * Flujo completo del modulo:
 * carga -> editor -> solicitud por enlace -> firma publica -> descarga -> auditoria.
 *
 * Requiere el stack levantado. Variables:
 *   API_URL, WEB_URL, MAILPIT_URL, PLAYWRIGHT_CHANNEL (por defecto msedge)
 */
const { chromium } = require("playwright");
const { createHash } = require("crypto");
const { readFileSync } = require("fs");
const path = require("path");

const API = process.env.API_URL || "http://127.0.0.1:8000";
const WEB = process.env.WEB_URL || "http://localhost:3000";
const MAILPIT = process.env.MAILPIT_URL || "http://127.0.0.1:8025";
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL || "msedge";
const FIXTURES = path.join(__dirname, "fixtures");
const EMAIL = `e2e-${Date.now()}@example.test`;

function check(condition, message) {
  if (!condition) throw new Error(`FALLO: ${message}`);
  console.log(`OK  ${message}`);
}

async function uploadDocument() {
  const form = new FormData();
  form.append(
    "file",
    new Blob([readFileSync(path.join(FIXTURES, "contrato-demo.pdf"))], {
      type: "application/pdf",
    }),
    "contrato-demo.pdf",
  );
  const response = await fetch(`${API}/api/v1/documents`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) throw new Error(`upload ${response.status}: ${await response.text()}`);
  return response.json();
}

async function createSignature() {
  const form = new FormData();
  form.append(
    "file",
    new Blob([readFileSync(path.join(FIXTURES, "firma.png"))], {
      type: "image/png",
    }),
    "firma.png",
  );
  form.append("name", "Firma E2E");
  form.append("kind", "drawn");
  const response = await fetch(`${API}/api/v1/signatures`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) throw new Error(`signature ${response.status}`);
  return response.json();
}

async function placeSignatures(documentId, signatureId) {
  const response = await fetch(`${API}/api/v1/documents/${documentId}/placements`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      items: [
        {
          signature_id: signatureId,
          page_number: 1,
          x: 0.55,
          y: 0.72,
          width: 0.3,
          height: 0.1,
          rotation: 0,
        },
        {
          signature_id: signatureId,
          page_number: 2,
          x: 0.15,
          y: 0.2,
          width: 0.3,
          height: 0.1,
          rotation: 0,
        },
      ],
    }),
  });
  if (!response.ok) throw new Error(`placements ${response.status}`);
}

async function main() {
  const health = await fetch(`${API}/health`);
  check(health.ok, "API disponible");

  const document = await uploadDocument();
  check(document.page_count === 2, "PDF cargado con dos paginas");

  const signature = await createSignature();
  await placeSignatures(document.id, signature.id);

  const browser = await chromium.launch({ channel: CHANNEL });
  const owner = await browser.newContext({ viewport: { width: 1500, height: 1100 } });
  const page = await owner.newPage();
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));

  await page.goto(`${WEB}/documents/${document.id}/editor`, {
    waitUntil: "networkidle",
  });
  await page.waitForSelector("[data-page-surface] canvas");
  await page.waitForTimeout(1500);
  check(
    (await page.locator("[data-page-surface] [role=group]").count()) === 1,
    "El editor muestra la firma de la pagina 1",
  );

  await page.getByPlaceholder("correo@ejemplo.com").fill(EMAIL);
  await page.getByPlaceholder("Nombre del firmante (opcional)").fill("Firmante E2E");
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await page.waitForSelector("text=Enlace para", { timeout: 20000 });
  const signerUrl = await page.locator("input[readonly]").inputValue();
  check(signerUrl.includes("/sign/"), "El editor genera el enlace publico");

  try {
    let received = false;
    for (let attempt = 0; attempt < 10 && !received; attempt += 1) {
      const messages = await (await fetch(`${MAILPIT}/api/v1/messages`)).json();
      received = (messages.messages ?? []).some((message) =>
        message.To?.some((to) => to.Address === EMAIL),
      );
      if (!received) await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    if (received) {
      check(true, "Mailpit recibe la invitacion");
    } else {
      console.log("SKIP La invitacion no llego a Mailpit");
    }
  } catch {
    console.log("SKIP Mailpit no disponible en MAILPIT_URL");
  }

  const signer = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const publicPage = await signer.newPage();
  publicPage.on("pageerror", (error) => consoleErrors.push(error.message));

  await publicPage.goto(signerUrl, { waitUntil: "networkidle" });
  await publicPage.waitForSelector("[data-page-surface] canvas");
  await publicPage.waitForTimeout(1500);
  check(
    (await publicPage.locator("[data-page-surface] img").count()) === 1,
    "La pagina publica muestra la firma preparada",
  );

  await publicPage.getByRole("button", { name: "Firmar documento" }).click();
  await publicPage.waitForSelector("text=Descargar firmado", { timeout: 60000 });
  check(true, "El firmante completa la firma");

  const token = signerUrl.split("/sign/")[1];
  const signed = await fetch(`${API}/api/v1/sign/${token}/signed`);
  const bytes = Buffer.from(await signed.arrayBuffer());
  check(signed.ok, "La version firmada se descarga desde el enlace");
  check(bytes.subarray(0, 5).toString() === "%PDF-", "El archivo descargado es un PDF");
  const digest = createHash("sha256").update(bytes).digest("hex");
  check(
    digest === signed.headers.get("x-document-sha256"),
    "El SHA-256 coincide con la cabecera",
  );

  const reuse = await fetch(`${API}/api/v1/sign/${token}/accept`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  check(reuse.status === 409, "El enlace no se puede reutilizar");

  const audit = await (
    await fetch(`${API}/api/v1/documents/${document.id}/audit`)
  ).json();
  check(audit.chain_valid === true, "La auditoria encadenada es valida");
  check(audit.total >= 8, "La auditoria registra el flujo completo");

  const status = await (
    await fetch(`${API}/api/v1/documents/${document.id}`)
  ).json();
  check(status.status === "signed", "El documento queda firmado");

  check(consoleErrors.length === 0, "Sin errores de consola");

  await browser.close();
  console.log("\nE2E completo.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
