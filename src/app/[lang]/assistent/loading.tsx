import { Loading } from "@/components/Loading";
import { getI18n } from "@/i18n/server";

export default async function AssistantLoading() {
  const { t } = await getI18n();
  return <Loading label={t.loading.default} />;
}
