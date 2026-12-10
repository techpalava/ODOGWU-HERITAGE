/**
 * Admin-only ordering for the Design Styles list (All Styles / Drafts grids).
 * Never used by the customer catalogue and never persisted.
 *
 * Design Style records carry no creation timestamp, so "newest" is derived from
 * the numeric sequence of the generated catalogue ID (ODGH-071 > ODGH-070; the
 * legacy ODG- prefix shares the same sequence). IDs without a sequence sort
 * after sequenced IDs, and remaining ties fall back to the existing admin
 * display order (displayOrder, name, id).
 */
import { getDesignStyleSequence } from "./designStyleId";

export type AdminDesignStyleSortMode = "newest" | "oldest" | "display_order";

export const DEFAULT_ADMIN_DESIGN_STYLE_SORT: AdminDesignStyleSortMode = "newest";

export const ADMIN_DESIGN_STYLE_SORT_OPTIONS: ReadonlyArray<{
  value: AdminDesignStyleSortMode;
  label: string;
}> = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "display_order", label: "Display order" },
];

export interface AdminDesignStyleSortable {
  readonly id: string;
  readonly name: string;
  readonly designStyleAuthority: { readonly displayOrder: number };
}

const compareDisplayOrder = (
  left: AdminDesignStyleSortable,
  right: AdminDesignStyleSortable,
): number => {
  const order =
    left.designStyleAuthority.displayOrder -
    right.designStyleAuthority.displayOrder;
  return order || left.name.localeCompare(right.name) || left.id.localeCompare(right.id);
};

const compareBySequence = (
  left: AdminDesignStyleSortable,
  right: AdminDesignStyleSortable,
  direction: 1 | -1,
): number => {
  const leftSequence = getDesignStyleSequence(left.id);
  const rightSequence = getDesignStyleSequence(right.id);
  if (leftSequence !== null && rightSequence !== null) {
    if (leftSequence !== rightSequence) {
      return direction * (leftSequence - rightSequence);
    }
  } else if (leftSequence !== null) {
    return -1;
  } else if (rightSequence !== null) {
    return 1;
  }
  return compareDisplayOrder(left, right);
};

export const sortAdminDesignStyles = <T extends AdminDesignStyleSortable>(
  styles: readonly T[],
  mode: AdminDesignStyleSortMode,
): T[] =>
  [...styles].sort((left, right) => {
    if (mode === "display_order") return compareDisplayOrder(left, right);
    return compareBySequence(left, right, mode === "newest" ? -1 : 1);
  });