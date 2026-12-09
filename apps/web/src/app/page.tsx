import Link from "next/link";

import { HeroPreview } from "@/components/hero-preview";
import {
  ArrowRight,
  CheckIcon,
  FileIcon,
  HashIcon,
  ShieldIcon,
  TargetIcon,
} from "@/components/icons";
import { SectionMark } from "@/components/rule";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { buttonClasses } from "@/components/ui/button";

const steps = [
  {
    title: "Suba el documento",
    description:
      "Arrastre un PDF. Verificamos el archivo, contamos las páginas y calculamos su huella.",
  },
  {
    title: "Ubique la firma",
    description:
      "Elija una firma guardada y muévala, gírela o redimensiónela hasta el punto exacto.",
  },
  {
    title: "Firme y descargue",
    description:
      "Estampamos las firmas, agregamos la constancia y conservamos el original intacto.",
  },
];

const evidence = [
  {
    icon: HashIcon,
    title: "Huella SHA-256",
    description:
      "El original y la versión firmada quedan identificados de forma única.",
  },
  {
    icon: ShieldIcon,
    title: "Registro encadenado",
    description:
      "Cada evento se fecha y se enlaza con el anterior; alterar uno rompe la cadena.",
  },
  {
    icon: TargetIcon,
    title: "Posición normalizada",
    description:
      "Página, coordenadas y tamaño se guardan relativos a la página, sin depender del zoom.",
  },
];

function AuditSlip() {
  const rows = [
    { label: "Documento", value: "contrato-servicios.pdf" },
    { label: "Versión", value: "Firmada · 3 páginas" },
    { label: "Registro", value: "Encadenado · 4 eventos" },
  ];

  return (
    <div className="relative mx-auto w-full max-w-md">
      <div
        aria-hidden="true"
        className="absolute inset-x-4 -bottom-2 top-4 rounded-[4px] border border-line bg-mist"
      />
      <div className="relative rounded-[4px] border border-line-strong bg-paper p-6 shadow-[0_18px_44px_-30px_rgba(22,36,44,0.55)]">
        <div className="flex items-start justify-between gap-4 border-b border-dashed border-line-strong pb-4">
          <div>
            <p className="font-display text-lg font-semibold">Constancia de firma</p>
            <p className="mt-1 text-xs text-ash">Emitida el 9 de diciembre de 2026</p>
          </div>
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-seal/60 text-seal">
            <CheckIcon className="size-5" />
          </span>
        </div>

        <dl className="mt-4 space-y-2.5 text-xs">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-baseline justify-between gap-4 border-b border-dotted border-line pb-2.5 last:border-0"
            >
              <dt className="text-ash">{row.label}</dt>
              <dd className="text-right font-medium">{row.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 rounded-[2px] bg-wash p-3">
          <p className="text-[11px] text-ash">Huella de la versión firmada</p>
          <p className="mt-1 break-all font-mono text-[10px] leading-relaxed text-ink">
            9f2c41ab7d0e5b18c3a96f24e8d1750b6c9a3e42d8f0a1c7b5e6482d9a0f3c17
          </p>
        </div>

        <div className="mt-5 flex items-end justify-between gap-4 border-t border-dashed border-line-strong pt-4">
          <span className="font-display text-lg italic text-ink">Firma verificada</span>
          <span className="rounded-[2px] border border-seal/60 px-2 py-1 text-[10px] font-medium text-seal">
            Original intacto
          </span>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />

      <main id="contenido" tabIndex={-1} className="flex-1">
        <section className="border-b border-line">
          <div className="mx-auto grid max-w-6xl gap-14 px-5 py-14 sm:px-6 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-16 lg:py-24">
            <div>
              <SectionMark className="rise">Firma electrónica simple</SectionMark>

              <h1
                className="rise mt-5 text-[clamp(2.6rem,6vw,4.35rem)] leading-[0.98] tracking-[-0.03em]"
                style={{ animationDelay: "70ms" }}
              >
                Firme el PDF.
                <br />
                En el lugar exacto.
              </h1>

              <p
                className="rise mt-6 max-w-lg text-base leading-relaxed text-ash"
                style={{ animationDelay: "140ms" }}
              >
                Coloque su firma sobre la página, ajústela con precisión y descargue la
                versión firmada. El original no se toca y cada cambio deja constancia.
              </p>

              <div
                className="rise mt-8 flex flex-wrap items-center gap-3"
                style={{ animationDelay: "210ms" }}
              >
                <Link href="/documents" className={buttonClasses({ size: "lg" })}>
                  Firmar un documento
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="#como-funciona"
                  className={buttonClasses({ variant: "secondary", size: "lg" })}
                >
                  Ver cómo funciona
                </Link>
              </div>

              <dl className="mt-10 grid max-w-md grid-cols-3 divide-x divide-line border-y border-line">
                <div className="py-4 pr-4">
                  <dt className="text-xs text-ash">Formato</dt>
                  <dd className="mt-1 text-sm font-medium">PDF</dd>
                </div>
                <div className="px-4 py-4">
                  <dt className="text-xs text-ash">Integridad</dt>
                  <dd className="mt-1 font-mono text-sm font-medium">SHA-256</dd>
                </div>
                <div className="py-4 pl-4">
                  <dt className="text-xs text-ash">Posición</dt>
                  <dd className="mt-1 text-sm font-medium">Exacta</dd>
                </div>
              </dl>
            </div>

            <div className="rise" style={{ animationDelay: "180ms" }}>
              <HeroPreview />
            </div>
          </div>
        </section>

        <section id="como-funciona" className="border-b border-line">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-6 lg:py-20">
            <div className="grid gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:gap-16">
              <div>
                <SectionMark>El flujo</SectionMark>
                <h2 className="mt-4 text-3xl font-semibold sm:text-[2.4rem] sm:leading-[1.05]">
                  Tres movimientos, del archivo a la firma.
                </h2>
                <p className="mt-4 max-w-sm text-sm leading-relaxed text-ash">
                  Sin instalaciones, sin pasos ocultos. El documento original se guarda
                  aparte y cada versión firmada conserva su propia huella.
                </p>
              </div>

              <ol>
                {steps.map((step, index) => (
                  <li
                    key={step.title}
                    className="grid grid-cols-[2.5rem_1fr] gap-4 border-t border-line py-6 first:border-t-0 first:pt-0 sm:grid-cols-[3.5rem_1fr] sm:gap-7"
                  >
                    <span
                      aria-hidden="true"
                      className="font-display text-2xl leading-none text-seal/85 tabular-nums"
                    >
                      0{index + 1}
                    </span>
                    <div>
                      <h3 className="text-lg font-medium">{step.title}</h3>
                      <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ash">
                        {step.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section id="evidencia" className="border-b border-line bg-wash/45">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 sm:px-6 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-16 lg:py-20">
            <div>
              <SectionMark>La constancia</SectionMark>
              <h2 className="mt-4 text-3xl font-semibold sm:text-[2.4rem] sm:leading-[1.05]">
                Cada firma deja constancia.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-ash">
                No basta con que la firma se vea: hay que poder demostrar qué
                documento se firmó, cuándo y sobre qué versión.
              </p>

              <ul className="mt-8 space-y-5">
                {evidence.map((item) => (
                  <li key={item.title} className="flex gap-3.5">
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[3px] border border-line bg-paper text-seal">
                      <item.icon className="size-4" />
                    </span>
                    <div>
                      <h3 className="text-sm font-medium">{item.title}</h3>
                      <p className="mt-0.5 text-sm leading-relaxed text-ash">
                        {item.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <AuditSlip />
          </div>
        </section>

        <section>
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-6 lg:py-20">
            <div className="relative overflow-hidden rounded-[5px] bg-ink px-6 py-10 text-paper sm:px-10 sm:py-12">
              <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="flex items-center gap-2 text-xs text-paper/60">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-seal" />
                    Su primer documento
                  </p>
                  <h2 className="mt-3 text-3xl font-semibold sm:text-4xl">
                    Firme hoy. Sin instalar nada.
                  </h2>
                  <p className="mt-3 max-w-md text-sm leading-relaxed text-paper/70">
                    Solo necesita un archivo PDF. Del resto nos ocupamos nosotros.
                  </p>
                </div>
                <Link
                  href="/documents"
                  className={buttonClasses({
                    variant: "seal",
                    size: "lg",
                    className: "ring-1 ring-paper/40 ring-offset-2 ring-offset-ink",
                  })}
                >
                  Abrir panel
                  <ArrowRight className="size-4" />
                </Link>
              </div>

              <div aria-hidden="true" className="mt-9 flex items-center gap-3">
                <span className="text-lg leading-none text-seal">×</span>
                <span className="h-px flex-1 bg-paper/20" />
                <FileIcon className="size-4 text-paper/40" />
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
