import type { UseQueryResult } from "@tanstack/react-query";
import type { ApiPublicSettings } from "@/lib/api/content";

export function PublicSettingsStatus({
  query,
}: {
  query: UseQueryResult<ApiPublicSettings, Error>;
}) {
  if (query.isPending) {
    return (
      <p className="sr-only" role="status">
        Loading public website settings…
      </p>
    );
  }

  if (!query.isError) return null;

  return (
    <div
      className="fixed right-4 top-20 z-[60] max-w-sm rounded-xl border border-destructive/30 bg-background p-4 text-sm shadow-lg"
      role="alert"
    >
      <p className="text-destructive">
        Couldn’t load public website settings: {query.error.message}
      </p>
      <button
        type="button"
        className="mt-2 font-semibold underline"
        onClick={() => void query.refetch()}
      >
        Retry
      </button>
    </div>
  );
}
