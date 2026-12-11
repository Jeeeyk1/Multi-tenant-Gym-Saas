/**
 * Money and payment-method display, shared by every screen that shows prices or renewals.
 * The API sends Decimal columns as strings ("1500"), so amounts are coerced with Number() first.
 */
export function formatMoney(amount: number | string): string {
  return `₱${Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: 'Cash',
  GCASH: 'GCash',
  BANK_TRANSFER: 'Bank transfer',
  CREDIT_CARD: 'Card',
  CARD: 'Card',
};

/**
 * Payment method in words. Renewals store the method as given: codes such as CASH or BANK_TRANSFER, or free
 * text typed on the staff renew sheet ("cash", "GCash"). Known methods get one label; anything else shows as typed.
 */
export function paymentMethodLabel(method: string): string {
  const key = method.trim().toUpperCase().replace(/\s+/g, '_');
  return PAYMENT_METHOD_LABEL[key] ?? method.trim();
}
