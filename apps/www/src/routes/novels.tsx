import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/section-page";
import { validateSectionSearch } from "@/lib/content";

export const Route = createFileRoute("/novels")({
  validateSearch: validateSectionSearch,
  component: function Page() {
    return <SectionPage type="novel" tag={Route.useSearch().tag} />;
  },
});
