import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/query";

const fetchClientConfig = () => unwrap(api.admin.config.get());

export type ClientConfig = Awaited<ReturnType<typeof fetchClientConfig>>;

export const clientConfigQuery = queryOptions({
  queryKey: ["settings", "client"],
  queryFn: fetchClientConfig,
});
