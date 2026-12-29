import { useState } from 'react'
import { Clock3, Search } from 'lucide-react'
import { formatMoney, selectItems, type Item, type Summary } from '../domain/order'
import s from './Products.module.css'

function Product({ item }: { item: Item }) {
  const matched = item.status === 'matched'
  return (
    <tr>
      <td>{item.id}</td>
      <th scope="row">
        <strong>{item.supplierName ?? item.clientName}</strong>
        {matched ? (
          <>
            <div>В заявке: {item.clientName}</div>
            <small>Арт. {item.supplierSku}</small>
          </>
        ) : (
          <span className={s.wait}>
            <Clock3 size={14} />
            Ожидает подбора
          </span>
        )}
      </th>
      <td data-label="Количество">
        {item.quantity} {item.unit}
      </td>
      <td data-label="Цена за ед.">{formatMoney(item.unitPriceKopecks)}</td>
      <td data-label="Сумма">{formatMoney(item.lineTotalKopecks)}</td>
      <td data-label="Отгрузка">
        {matched ? (item.shippingEta?.replace(/(\d)-(\d)/, '$1–$2') ?? 'Срок уточняется') : '—'}
      </td>
    </tr>
  )
}

export function Products({ items, summary }: { items: Item[]; summary: Summary }) {
  const [filter, setFilter] = useState<'all' | Item['status']>('all')
  const [search, setSearch] = useState('')
  const visible = selectItems(items, filter, search)
  const filters = [
    ['all', 'Все', summary.total],
    ['matched', 'Подобрано', summary.count],
    ['pending', 'Ожидают подбора', summary.pending],
  ] as const
  return (
    <section className={s.products} aria-labelledby="products">
      <div className={s.toolbar}>
        <h2 id="products">Состав заявки</h2>
        <div className={s.filters} role="group" aria-label="Фильтр по статусу">
          {filters.map(([id, text, count]) => (
            <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              {text} <span>{count}</span>
            </button>
          ))}
        </div>
        <label className={s.search}>
          <Search size={17} />
          <input
            aria-label="Поиск по товарам"
            type="search"
            placeholder="Название или артикул"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {visible.length ? (
        <table aria-labelledby="products">
          <thead>
            <tr>
              {['№', 'Наименование', 'Кол-во', 'Цена за ед.', 'Сумма', 'Отгрузка'].map((text) => (
                <th key={text} scope="col">
                  {text}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((item) => (
              <Product key={item.id} item={item} />
            ))}
          </tbody>
        </table>
      ) : (
        <div className={s.empty} role="status">
          Товары не найдены{' '}
          <button
            onClick={() => {
              setFilter('all')
              setSearch('')
            }}
          >
            Сбросить фильтры
          </button>
        </div>
      )}
      <div className={s.total}>
        <div>
          <h3>Итого по заявке</h3>
          <p>
            {summary.count ? 'Учтены только подобранные позиции.' : 'Стоимость пока неизвестна.'}{' '}
            {summary.pending > 0 && 'После подбора сумма может измениться.'}
          </p>
        </div>
        <strong>{formatMoney(summary.amount)}</strong>
      </div>
    </section>
  )
}
