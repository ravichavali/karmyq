/**
 * Shared status badge classes for ADR pages (the index and the [slug] page).
 * Every pair is a karmyq palette pair; the Sprint 149 contrast gate checks each one.
 */
export function adrStatusClasses(status: string): string {
  switch (status) {
    case 'implemented':
      return 'bg-karmyq-green-50 text-karmyq-green-800';
    case 'accepted':
      return 'bg-karmyq-teal-50 text-karmyq-teal-800';
    case 'proposed':
      return 'bg-karmyq-orange-50 text-karmyq-orange-800';
    default:
      // superseded, deprecated and anything unknown
      return 'bg-karmyq-brown-100 text-karmyq-brown-800';
  }
}
