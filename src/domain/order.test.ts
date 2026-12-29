import { describe, it, expect } from 'vitest'
import data from '../data/order.json'
import { getView, scenarios, type Scenario } from '../data/scenarios'
import { approveProposal, orderSchema, formatMoney, selectItems, summarize } from './order'

const order = orderSchema.parse(data)
const { items } = order

describe('Стоимость и прогресс', () => {
  it('считает сумму в копейках, пропуская неподобранный товар', () => {
    expect(summarize(items)).toEqual({ count: 9, total: 10, pending: 1, amount: 13178600 })
    expect(summarize(items.slice(0, 1)).amount).toBe(1630400)
  })
  it('сохраняет точность копеек во всём диапазоне безопасных целых', () => {
    expect(formatMoney(1)).toMatch(/^0,01\s₽$/)
    expect(formatMoney(Number.MAX_SAFE_INTEGER)).toMatch(/^90\s071\s992\s547\s409,91\s₽$/)
    expect(formatMoney(Number.MAX_SAFE_INTEGER - 1)).toMatch(/,90\s₽$/)
  })
  it('не показывает ноль при отсутствии цены', () => {
    expect(summarize([])).toEqual({ count: 0, total: 0, pending: 0, amount: null })
    expect(summarize(items.slice(-1)).amount).toBeNull()
    expect(formatMoney(null)).toBe('—')
  })
  it('отличает бесплатный товар от позиции без цены', () => {
    const first = items.find((item) => item.status === 'matched')!
    expect(summarize([{ ...first, unitPriceKopecks: 0, lineTotalKopecks: 0 }]).amount).toBe(0)
    expect(formatMoney(0)).toMatch(/^0\s₽$/)
    expect(formatMoney(203850)).toMatch(/^2\s038,50\s₽$/)
  })
})
describe('Проверка данных', () => {
  it.each([{ totalKopecks: 0 }, { processedCount: 1 }, { totalCount: 99 }, { currency: 'USD' }])(
    'отклоняет изменения %o',
    (change) => {
      expect(orderSchema.safeParse({ ...data, ...change }).success).toBe(false)
    },
  )
  it('изолирует ошибку произведения при неизменных суммах', () => {
    const copy = structuredClone(data)
    copy.items[0]!.unitPriceKopecks = 203801
    const result = orderSchema.safeParse(copy)
    expect(result.error?.issues).toEqual([
      {
        code: 'custom',
        path: ['items', 0, 'lineTotalKopecks'],
        message: 'Сумма позиции не равна произведению количества и цены',
      },
    ])
  })
  it('отклоняет дубликат и цену в pending', () => {
    for (const [index, fields] of [
      [1, { id: 1 }],
      [9, { unitPriceKopecks: 0 }],
    ] as const) {
      const copy = structuredClone(data)
      Object.assign(copy.items[index]!, fields)
      expect(orderSchema.safeParse(copy).success).toBe(false)
    }
  })
})
describe('Сценарии', () => {
  it('сохраняет оригинал и выдаёт PDF только для него', () => {
    const before = structuredClone(order)
    for (const key of Object.keys(scenarios) as Scenario[]) {
      expect(getView(order, key).invoice).toEqual(key === 'original' ? order.invoice : undefined)
    }
    expect(order).toEqual(before)
  })
  it('обновляет количество и сумму при подборе', () => {
    expect(summarize(getView(order, 'received').items).count).toBe(0)
    expect(summarize(getView(order, 'matching').items).count).toBe(5)
    expect(summarize(getView(order, 'review').items)).toMatchObject({ count: 10, amount: 13758600 })
  })
  it('ищет по обоим именам и артикулу вместе со статусом', () => {
    for (const query of ['  sinikon ', 'НПВХ для наружной', 'demo-001']) {
      expect(selectItems(items, 'matched', query)).toEqual(items.slice(0, 1))
      expect(selectItems(items, 'pending', query)).toEqual([])
    }
  })
})

describe('Привязка документа и синтетического предложения', () => {
  it.each([
    { number: '123' },
    { paymentStatus: 'paid' },
    { invoice: { ...order.invoice, number: 'DEMO-0' } },
    { payer: { ...order.payer, name: 'Другой покупатель' } },
    { items: items.map((item) => (item.id === 1 ? { ...item, supplierSku: 'Другой' } : item)) },
    { items: getView(order, 'received').items, processedCount: 0, totalKopecks: 0 },
  ])('не выдаёт PDF для изменённого снимка %#', (change) => {
    const changed = orderSchema.parse({ ...order, ...change })
    expect(getView(changed, 'original').invoice).toBeUndefined()
  })
  it.each(['review', 'preparing', 'shipped'] as const)(
    'не подменяет неизвестный товар в %s',
    (scenario) => {
      const pending = getView(order, 'received').items[0]!
      const changed = orderSchema.parse({
        ...order,
        items: [pending, ...items.slice(1)],
        processedCount: 8,
        totalKopecks: 11548200,
      })
      const view = getView(changed, scenario)
      expect(view.items[0]).toEqual(pending)
      expect(view.items[9]).toMatchObject({ id: 10, status: 'matched', supplierSku: 'SIM-010' })
      expect(view.stage).toBe('matching')
      expect(view.payment).toBe('not_issued')
    },
  )
  it('только согласование переводит в ожидание счёта', () => {
    expect(approveProposal('review')).toBe('awaitingInvoice')
    expect(approveProposal('matching')).toBe('matching')
    expect(approveProposal('awaitingInvoice')).toBe('awaitingInvoice')
  })
})
