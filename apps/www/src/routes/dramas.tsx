import { createFileRoute } from "@tanstack/react-router";
import { SectionPage } from "@/components/section-page";

export const Route = createFileRoute("/dramas")({
  component: () => <SectionPage type="drama" />,
});
