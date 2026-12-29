import { z } from 'zod'

const label = z.string().trim().min(1)
const money = z.int().nonnegative()
const base = z.object({
  id: z.int().positive(),
  clientName: label,
  quantity: z.int().positive(),
  unit: label,
})
const itemSchema = z.discriminatedUnion('status', [
  base
    .extend({
      status: z.literal('matched'),
      supplierName: label,
      supplierSku: label,
      unitPriceKopecks: money,
      lineTotalKopecks: money,
      shippingEta: label.nullable(),
    })
    .refine((item) => item.quantity * item.unitPriceKopecks === item.lineTotalKopecks, {
      path: ['lineTotalKopecks'],
      message: 'Сумма позиции не равна произведению количества и цены',
    }),
  base.extend({
    status: z.literal('pending'),
    supplierName: z.null(),
    supplierSku: z.null(),
    unitPriceKopecks: z.null(),
    lineTotalKopecks: z.null(),
    shippingEta: z.null(),
  }),
])

export type Item = z.infer<typeof itemSchema>
export type Payment = 'not_issued' | 'unpaid' | 'paid'
export const steps = {
  received: 'Получена',
  matching: 'Подбор',
  review: 'Согласование',
  awaitingInvoice: 'Ждём счёт',
  preparing: 'Подготовка',
  shipped: 'Отгружена',
}
export type Stage = keyof typeof steps

export function approveProposal(stage: Stage): Stage {
  return stage === 'review' ? 'awaitingInvoice' : stage
}

export function summarize(items: readonly Item[]) {
  const matched = items.filter((item) => item.status === 'matched')
  const count = matched.length
  return {
    count,
    total: items.length,
    pending: items.length - count,
    amount: count ? matched.reduce((sum, item) => sum + item.lineTotalKopecks, 0) : null,
  }
}
export type Summary = ReturnType<typeof summarize>

export const orderSchema = z
  .object({
    number: label,
    paymentStatus: z.enum(['unpaid', 'paid']),
    processedCount: z.int().nonnegative(),
    totalCount: z.int().nonnegative(),
    currency: z.literal('RUB'),
    totalKopecks: money,
    payer: z.object({
      name: label,
      inn: z.string().regex(/^\d{10}$/),
      kpp: z.string().regex(/^\d{9}$/),
      address: label,
      email: z.email(),
      isFictional: z.literal(true),
      note: label,
    }),
    invoice: z.object({
      number: label,
      filename: z.literal('invoice-demo.pdf'),
      url: z.literal('/materials/invoice-demo.pdf'),
      isTraining: z.literal(true),
      note: label,
    }),
    items: z.array(itemSchema),
  })
  .refine((order) => {
    const { count, total, amount } = summarize(order.items)
    return (
      total === order.totalCount &&
      count === order.processedCount &&
      (amount ?? 0) === order.totalKopecks &&
      new Set(order.items.map((item) => item.id)).size === total
    )
  })
export type Order = z.infer<typeof orderSchema>
export type View = {
  items: Item[]
  stage: Stage
  payment: Payment
  invoice?: Order['invoice']
  invoiceMismatch?: boolean
}

const wholeRubles = new Intl.NumberFormat('ru-RU')
export function formatMoney(kopecks: number | null) {
  if (kopecks === null) return '—'
  // Разделяем целые части до форматирования, чтобы не потерять копейку у MAX_SAFE_INTEGER.
  const cents = kopecks % 100
  const whole = (kopecks - cents) / 100
  return wholeRubles.format(whole) + (cents ? ',' + String(cents).padStart(2, '0') : '') + '\u00a0₽'
}

export function selectItems(items: Item[], filter: 'all' | Item['status'], search: string) {
  const needle = search.trim().toLowerCase()
  return items.filter(
    (item) =>
      (filter === 'all' || item.status === filter) &&
      [item.clientName, item.supplierName, item.supplierSku].some((text) =>
        text?.toLowerCase().includes(needle),
      ),
  )
}
