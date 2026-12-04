import Link from "next/link";
import { notFound } from "next/navigation";
import { Kaart } from "@/components/ui";
import { FaseKop, laadFase } from "../kop";
import { WedstrijdImport } from "./formulier";

export default async function Import({ params, searchParams }: PageProps<"/[org]/beheer/fasen/[fase]/import">) {
  const { org, fase: faseId } = await params;
  const zoek = await searchParams;
  const data = await laadFase(org, faseId);
  if (data.fase.type !== "handmatig" || !data.fase.poules[0]) notFound();
  return (
    <>
      <FaseKop org={org} data={data} actief="programma" zoek={zoek} />
      <Kaart titel="Wedstrijden importeren">
        <div className="mb-4 max-w-prose text-sm text-leisteen">
          <p>
            Eén wedstrijd per regel: <strong>thuis; uit</strong>, en eventueel <strong>datum; tijd; veld</strong>. Een kopregel mag, en Excel
            (opslaan als CSV) werkt ook. De teams moeten al bestaan; ze worden automatisch aan deze fase toegevoegd.
          </p>
          <p className="mt-2">
            Je krijgt een waarschuwing als teams twee keer tegen elkaar spelen of niet even vaak spelen, maar de wedstrijden worden wel
            toegevoegd. Alles komt eerst als concept in het{" "}
            <Link className="underline" href={`/${org}/beheer/fasen/${faseId}`}>
              programma
            </Link>
            .
          </p>
        </div>
        <WedstrijdImport org={org} faseId={faseId} pouleId={data.fase.poules[0].id} />
      </Kaart>
    </>
  );
}
