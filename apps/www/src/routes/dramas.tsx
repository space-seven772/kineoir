import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/section-page";
import { validateSectionSearch } from "@/lib/content";

export const Route = createFileRoute("/dramas")({
  validateSearch: validateSectionSearch,
  component: function Page() {
    return <SectionPage type="drama" tag={Route.useSearch().tag} />;
  },
});
