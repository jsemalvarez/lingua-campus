import { redirect } from "next/navigation";

/** «Eliminadas» pasó a ser «Correcciones» (FIN-40). Para quien guardó la dirección vieja. */
export default function FeeDeletionsPage() {
    redirect("/payments/corrections");
}
