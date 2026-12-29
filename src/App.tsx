import { useState, useRef } from 'react'
import { Building2, ChevronDown, FlaskConical, X } from 'lucide-react'
import { orderSchema, summarize, type Order } from './domain/order'
import { getView, scenarios, type Scenario } from './data/scenarios'
import { Overview } from './components/Overview'
import { Products } from './components/Products'
import s from './App.module.css'

function Payer({ payer }: { payer: Order['payer'] }) {
  const dialog = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        className={s.company}
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
      >
        <Building2 size={19} />
        {payer.name}
        <span>Реквизиты</span>
      </button>
      <dialog ref={dialog} aria-labelledby="payer-title">
        <div className={s.row}>
          <h2 id="payer-title">Реквизиты плательщика</h2>
          <button aria-label="Закрыть" onClick={() => dialog.current?.close()}>
            <X size={20} />
          </button>
        </div>
        <dl>
          <dt>Организация</dt>
          <dd>{payer.name}</dd>
          <dt>ИНН</dt>
          <dd>{payer.inn}</dd>
          <dt>КПП</dt>
          <dd>{payer.kpp}</dd>
          <dt>Адрес</dt>
          <dd>{payer.address}</dd>
          <dt>Эл. почта</dt>
          <dd>{payer.email}</dd>
        </dl>
        <p>{payer.note}</p>
      </dialog>
    </>
  )
}

function OrderPage({ order, scenario }: { order: Order; scenario: Scenario }) {
  const view = getView(order, scenario)
  const summary = summarize(view.items)
  return (
    <>
      <div className={s.heading}>
        <h1>Заявка №{order.number}</h1>
        <Payer payer={order.payer} />
      </div>
      {scenario !== 'original' && (
        <p className={s.demo} role="status">
          Демонстрационный сценарий. Используются синтетические данные, действия не отправляются
          поставщику.
        </p>
      )}
      {summary.total === 0 ? (
        <p role="status">В заявке пока нет товаров.</p>
      ) : (
        <>
          <Overview view={view} summary={summary} />
          <Products items={view.items} summary={summary} />
        </>
      )}
    </>
  )
}

export function App({ data }: { data: unknown }) {
  const [scenario, setScenario] = useState<Scenario>('original')
  const result = orderSchema.safeParse(data)
  return (
    <>
      <header>
        <div className={s.row}>
          <div className={s.brand}>
            <img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" width="34" height="34" />
            Кабинет покупателя
          </div>
          {result.success && (
            <label className={s.switcher}>
              <FlaskConical size={16} /> <span>Демо-сценарий</span>
              <select
                aria-label="Демо-сценарий"
                value={scenario}
                onChange={(event) => setScenario(event.target.value as Scenario)}
              >
                {Object.entries(scenarios).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} />
            </label>
          )}
        </div>
      </header>
      <main>
        {result.success ? (
          <OrderPage key={scenario} scenario={scenario} order={result.data} />
        ) : (
          <section role="alert">
            <h1>Не удалось показать заявку</h1>
            <p>Данные заявки неполные или суммы не совпадают. Уточните информацию у поставщика.</p>
          </section>
        )}
      </main>
    </>
  )
}
