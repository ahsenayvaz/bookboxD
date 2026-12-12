import { Loading } from "@/components/Loading";
import { getI18n } from "@/i18n/server";

export default async function DiscoverLoading() {
  const { t } = await getI18n();
  return <Loading label={t.loading.discover} />;
}
