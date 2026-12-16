import { SectionNotFound } from "@/components/layout/boundaries/SectionNotFound";

export default function NotFound() {
  return (
    <SectionNotFound
      message="Este endereço não existe ou o conteúdo foi removido."
      backHref="/mesas"
      backLabel="Minhas campanhas"
    />
  );
}
