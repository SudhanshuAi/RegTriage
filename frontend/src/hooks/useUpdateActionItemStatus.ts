import {
  useMutation,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import {
  patchActionItemStatus,
  type ActionItem,
  type ActionStatus,
  type PaginatedActionItems,
  type PatchStatusResponse,
} from "../api/actionItems";

type UpdateArgs = {
  id: string;
  status: ActionStatus;
  note?: string;
};

function patchCachedLists(
  queryClient: ReturnType<typeof useQueryClient>,
  id: string,
  updater: (item: ActionItem) => ActionItem,
) {
  const entries = queryClient.getQueriesData<PaginatedActionItems>({
    queryKey: ["action-items"],
  });
  for (const [key, value] of entries) {
    if (!value) continue;
    queryClient.setQueryData<PaginatedActionItems>(key, {
      ...value,
      data: value.data.map((row) => (row.id === id ? updater(row) : row)),
    });
  }
}

export function useUpdateActionItemStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, status, note }: UpdateArgs) =>
      patchActionItemStatus(id, status, { note }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ["action-items"] });

      const previous = queryClient.getQueriesData<PaginatedActionItems>({
        queryKey: ["action-items"],
      });

      patchCachedLists(queryClient, id, (row) => ({
        ...row,
        status,
        updatedAt: new Date().toISOString(),
      }));

      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (!context?.previous) return;
      for (const [key, value] of context.previous) {
        queryClient.setQueryData(key as QueryKey, value);
      }
    },
    onSuccess: (result: PatchStatusResponse) => {
      patchCachedLists(queryClient, result.data.id, () => result.data);
      void queryClient.invalidateQueries({
        queryKey: ["action-item-audit", result.data.id],
      });
      void queryClient.invalidateQueries({ queryKey: ["action-items"] });
    },
  });
}
