/**
 * Shared HTTP method badge classes for the API reference and service pages.
 * Every pair is a karmyq palette pair; the Sprint 149 contrast gate checks each one.
 */
export const methodColors: Record<string, string> = {
  GET: 'bg-karmyq-teal-100 text-karmyq-teal-800',
  POST: 'bg-karmyq-green-100 text-karmyq-green-800',
  PUT: 'bg-karmyq-brown-200 text-karmyq-brown-900',
  PATCH: 'bg-karmyq-orange-100 text-karmyq-orange-800',
  DELETE: 'bg-karmyq-orange-800 text-karmyq-orange-50',
};
