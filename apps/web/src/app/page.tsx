import Link from "next/link";

import { HeroPreview } from "@/components/hero-preview";
import { ArrowRight, FileIcon, HashIcon, ShieldIcon, TargetIcon } from "@/components/icons";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { buttonClasses } from "@/components/ui/button";

const steps = [
  {
    number: "01",
    title: "Suba el documento",
    description: "Seleccione un PDF o arrástrelo al panel. Verificamos el archivo y calculamos su huella.",
  },
  {
    number: "02",
    title: "Ubique la firma",
    description: "Elija su firma y muévala, gírela o redimensiónela sobre la página hasta el punto exacto.",
  },
  {
    number: "03",
    title: "Firme y descargue",
    description: "Generamos una nueva versión firmada, conservamos el original y dejamos la evidencia.",
  },
];

const evidence = [
  {
    icon: HashIcon,
    title: "Hash SHA-256",
    description: "El original y el documento firmado quedan identificados de forma única e inmutable.",
  },
  {
    icon: ShieldIcon,
    title: "Registro encadenado",
    description: "Cada acción se fecha y se enlaza con la anterior para detectar cualquier alteración.",
  },
  {
    icon: TargetIcon,
    title: "Posición exacta",
    description: "Página, coordenadas y tamaño se guardan normalizados, sin depender del zoom.",
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />

      <main className="flex-1">
        <section className="border-b border-line">
          <div className="mx-auto grid max-w-6xl gap-14 px-6 py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-20 lg:py-24">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-ash">
                Módulo · Firma electrónica
              </p>

              <h1 className="mt-6 text-5xl font-semibold leading-[0.95] tracking-tight text-balance sm:text-6xl">
                Firme en el lugar exacto.
              </h1>

              <p className="mt-6 max-w-lg text-base leading-relaxed text-ash text-pretty">
                Suba un PDF, coloque su firma con precisión y descargue el resultado.
                Sin pasos innecesarios y con evidencia de cada cambio.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Link href="/documents" className={buttonClasses({ size: "lg" })}>
                  Comenzar con un documento
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="#pasos"
                  className={buttonClasses({ variant: "secondary", size: "lg" })}
                >
                  Cómo funciona
                </Link>
              </div>

              <dl className="mt-12 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-6">
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ash">
                    Formato
                  </dt>
                  <dd className="mt-2 text-sm font-medium">PDF</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ash">
                    Integridad
                  </dt>
                  <dd className="mt-2 text-sm font-medium">SHA-256</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-ash">
                    Posición
                  </dt>
                  <dd className="mt-2 text-sm font-medium">Exacta</dd>
                </div>
              </dl>
            </div>

            <HeroPreview />
          </div>
        </section>

        <section id="pasos" className="border-b border-line">
          <div className="mx-auto max-w-6xl px-6 py-16 lg:py-20">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-ash">
                  Flujo
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight">
                  Tres pasos, sin fricción.
                </h2>
              </div>
              <p className="max-w-sm text-sm leading-relaxed text-ash">
                El documento original nunca se modifica. Cada versión firmada se guarda
                por separado y conserva su propia huella.
              </p>
            </div>

            <ol className="mt-12 grid gap-px border border-line bg-line sm:grid-cols-3">
              {steps.map((step) => (
                <li key={step.number} className="bg-paper p-8">
                  <span className="font-mono text-[11px] tabular-nums tracking-[0.18em] text-ash">
                    {step.number}
                  </span>
                  <h3 className="mt-6 text-lg font-medium tracking-tight">{step.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-ash">{step.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="evidencia" className="border-b border-ink bg-ink text-paper">
          <div className="mx-auto grid max-w-6xl gap-12 px-6 py-16 lg:grid-cols-2 lg:items-center lg:py-20">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-paper/50">
                Evidencia
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance">
                Cada firma deja rastro.
              </h2>
              <p className="mt-5 max-w-md text-sm leading-relaxed text-paper/60">
                No solo importa dónde se ve la firma, sino demostrar qué documento se
                firmó, cuándo y sobre qué versión. Por eso cada paso queda registrado.
              </p>
              <div className="mt-8 inline-flex items-center gap-3 border border-paper/20 px-4 py-3">
                <FileIcon className="size-4 text-paper/60" />
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-paper/70">
                  Original inmutable · versiones separadas
                </span>
              </div>
            </div>

            <ul className="divide-y divide-paper/15 border-y border-paper/15">
              {evidence.map((item) => (
                <li key={item.title} className="flex gap-5 py-6">
                  <item.icon className="mt-0.5 size-5 shrink-0 text-paper/60" />
                  <div>
                    <h3 className="text-sm font-medium">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-paper/60">
                      {item.description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section>
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 py-16 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">
                Listo para su primer documento.
              </h2>
              <p className="mt-2 text-sm text-ash">
                Solo necesita un archivo PDF. El resto lo guiamos.
              </p>
            </div>
            <Link href="/documents" className={buttonClasses({ size: "lg" })}>
              Abrir panel
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
