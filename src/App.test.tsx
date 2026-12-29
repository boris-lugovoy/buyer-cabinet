import { it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'
import data from './data/order.json'

it('открывает исходные данные и показывает действие покупателя', () => {
  render(<App data={data} />)
  expect(screen.getByRole('combobox')).toHaveValue('original')
  expect(screen.getByText('Действий от вас не требуется')).toBeVisible()
  expect(screen.getByText('Не оплачено')).toBeVisible()
  expect(screen.getByRole('link')).toHaveAttribute('download', 'invoice-demo.pdf')
  expect(screen.getByText(data.invoice.note)).toBeVisible()
})
it('показывает количество без нулевой цены для pending', async () => {
  const user = userEvent.setup()
  render(<App data={data} />)
  await user.click(screen.getByRole('button', { name: /Ожидают подбора/ }))
  const table = within(screen.getByRole('table'))
  expect(table.getByText('4 шт.')).toBeVisible()
  expect(table.getByText('Ожидает подбора')).toBeVisible()
  expect(table.queryByText(/₽/)).toBeNull()
})
it('меняет этапы и сбрасывает согласование при смене демо', async () => {
  const user = userEvent.setup()
  render(<App data={data} />)
  const select = screen.getByRole('combobox')
  await user.selectOptions(select, 'received')
  expect(screen.getByText('Уточняется')).toBeVisible()
  expect(screen.queryByRole('link')).toBeNull()
  await user.selectOptions(select, 'review')
  await user.click(screen.getByText('Согласовать предложение'))
  expect(screen.getByText('Предложение согласовано')).toHaveFocus()
  expect(screen.getByText('Ждём счёт')).toHaveAttribute('aria-current', 'step')
  expect(screen.getByText('Согласование')).not.toHaveAttribute('aria-current')
  expect(screen.getByText('Счёт не выставлен')).toBeVisible()
  await user.selectOptions(select, 'shipped')
  expect(screen.getByText('Товары отгружены')).toBeVisible()
  await user.selectOptions(select, 'review')
  expect(screen.getByText('Согласовать предложение')).toBeEnabled()
})
it('показывает пустое состояние без счёта', () => {
  render(<App data={{ ...data, items: [], totalCount: 0, processedCount: 0, totalKopecks: 0 }} />)
  expect(screen.getByText('В заявке пока нет товаров.')).toBeVisible()
  expect(screen.queryByRole('link')).toBeNull()
})
it('скрывает некорректную заявку', () => {
  render(<App data={{ ...data, totalKopecks: 1 }} />)
  expect(screen.getByRole('alert')).toHaveTextContent('Не удалось показать заявку')
  expect(screen.queryByRole('link')).toBeNull()
})

it('не предлагает скачать счёт при расхождении данных', () => {
  render(<App data={{ ...data, paymentStatus: 'paid' }} />)
  expect(screen.getByText('Оплачено')).toBeVisible()
  expect(screen.getByText(/Счёт не соответствует заявке/)).toBeVisible()
  expect(screen.queryByRole('link')).toBeNull()
})
