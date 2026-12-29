import original from './order.json'
import { orderSchema, type Item, type Order, type View } from '../domain/order'

declare const __INVOICE_VERIFIED__: boolean

// Сравниваем уже разобранные схемой данные с одинаковым порядком полей.
const snapshot = orderSchema.safeParse(original)
function invoiceFor(order: Order) {
  if (
    __INVOICE_VERIFIED__ &&
    snapshot.success &&
    JSON.stringify(order) === JSON.stringify(snapshot.data)
  )
    return order.invoice
}

export const scenarios = {
  original: 'Исходная заявка',
  received: 'Заявка получена',
  matching: 'Идёт подбор',
  review: 'Предложение готово',
  preparing: 'Заказ оплачен',
  shipped: 'Заказ отгружен',
}
export type Scenario = keyof typeof scenarios

function pending({ id, clientName, quantity, unit }: Item): Item {
  return {
    id,
    clientName,
    quantity,
    unit,
    status: 'pending',
    supplierName: null,
    supplierSku: null,
    shippingEta: null,
    unitPriceKopecks: null,
    lineTotalKopecks: null,
  }
}

const offers = new Map([
  [
    10,
    {
      supplierName: 'Тройник ПВХ переходной DN160/110, 45°',
      supplierSku: 'SIM-010',
      unitPriceKopecks: 145000,
      shippingEta: '5-7 рабочих дней после оплаты',
    },
  ],
])

function complete(item: Item): Item {
  const offer = offers.get(item.id)
  if (item.status === 'matched' || !offer) return item
  return {
    ...item,
    ...offer,
    status: 'matched',
    lineTotalKopecks: item.quantity * offer.unitPriceKopecks,
  }
}

export function getView(order: Order, scenario: Scenario): View {
  const { items } = order
  switch (scenario) {
    case 'original': {
      const invoice = invoiceFor(order)
      return {
        items,
        stage: 'matching',
        payment: order.paymentStatus,
        invoice,
        invoiceMismatch: !invoice,
      }
    }
    case 'received':
      return { items: items.map(pending), stage: scenario, payment: 'not_issued' }
    case 'matching':
      return {
        items: items.map((item, index) => (index < 5 ? item : pending(item))),
        stage: scenario,
        payment: 'not_issued',
      }
    case 'review':
    case 'preparing':
    case 'shipped': {
      const proposed = items.map(complete)
      if (proposed.some((item) => item.status === 'pending')) {
        return { items: proposed, stage: 'matching', payment: 'not_issued' }
      }
      return {
        items: proposed,
        stage: scenario,
        payment: scenario === 'review' ? 'not_issued' : 'paid',
      }
    }
  }
}
