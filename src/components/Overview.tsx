import { useEffect, useRef, useState } from 'react'
import { Check, CircleCheck, Download, FileText, Info } from 'lucide-react'
import { approveProposal, steps, formatMoney, type Summary, type View } from '../domain/order'
import s from './Overview.module.css'

const paymentLabels = { not_issued: 'Счёт не выставлен', unpaid: 'Не оплачено', paid: 'Оплачено' }
const titles = {
  received: 'Заявка получена',
  matching: 'Подбираем товары',
  review: 'Предложение готово',
  awaitingInvoice: 'Предложение согласовано',
  preparing: 'Готовим к отгрузке',
  shipped: 'Товары отгружены',
}
const next = {
  received: 'Далее начнём подбор товаров у поставщиков.',
  matching: 'Затем отправим предложение на согласование.',
  review: 'После согласования подготовим счёт.',
  awaitingInvoice: 'Теперь поставщик подготовит счёт.',
  preparing: 'Далее передадим товары в отгрузку.',
  shipped: 'Все позиции переданы в отгрузку.',
}

export function Overview({ view, summary }: { view: View; summary: Summary }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [stage, setStage] = useState(view.stage)
  useEffect(() => {
    if (stage === 'awaitingInvoice') heading.current?.focus()
  }, [stage])
  const { invoice, payment } = view
  const timeline = Object.entries(steps).filter(
    ([key]) => key !== 'awaitingInvoice' || stage === key,
  )
  const current = timeline.findIndex(([key]) => key === stage)
  return (
    <div className={s.overview}>
      <section className={s.progress} aria-label="Обработка заявки">
        <div className={s.description} aria-live="polite">
          <h2 ref={heading} tabIndex={-1}>
            {titles[stage]}
          </h2>
          <p>
            Подобрано{' '}
            <strong>
              {summary.count} из {summary.total}
            </strong>{' '}
            позиций. {next[stage]}
          </p>
        </div>
        <ol aria-label="Этапы заявки">
          {timeline.map(([key, label], index) => {
            const done = index < current || (index === current && stage === 'shipped')
            return (
              <li
                key={key}
                className={done ? s.done : index === current ? s.active : ''}
                aria-current={index === current ? 'step' : undefined}
              >
                <span>{done ? <Check size={15} strokeWidth={3} /> : index + 1}</span>
                {label}
              </li>
            )
          })}
        </ol>
        <div className={s.action}>
          {stage === 'review' ? (
            <>
              <Info size={18} />
              Проверьте товары и цены.
              <button onClick={() => setStage(approveProposal)}>Согласовать предложение</button>
            </>
          ) : (
            <>
              <CircleCheck size={18} />
              Действий от вас не требуется
            </>
          )}
        </div>
      </section>
      <section className={s.invoice} aria-label="Стоимость и оплата">
        <div className={s.invoiceTitle}>
          <FileText size={18} />
          {invoice ? 'Счёт ' + invoice.number : 'Стоимость заявки'}
          <span className={payment === 'unpaid' ? s.unpaid : ''}>{paymentLabels[payment]}</span>
        </div>
        <div className={s.price}>
          {summary.amount === null ? 'Уточняется' : formatMoney(summary.amount)}
        </div>
        <p>
          {summary.amount === null
            ? 'Стоимость появится после подбора товаров.'
            : summary.pending
              ? 'Только подобранные позиции. Сумма может измениться.'
              : 'Все позиции учтены в сумме'}
        </p>
        {invoice ? (
          <>
            <a download={invoice.filename} href={import.meta.env.BASE_URL + invoice.url.slice(1)}>
              <Download size={18} /> Скачать счёт <span>PDF</span>
            </a>
            <small>{invoice.note}</small>
          </>
        ) : (
          <small>
            {view.invoiceMismatch
              ? 'Счёт не соответствует заявке. Скачивание недоступно.'
              : 'Учебный сценарий. Документ недоступен.'}
          </small>
        )}
      </section>
    </div>
  )
}
