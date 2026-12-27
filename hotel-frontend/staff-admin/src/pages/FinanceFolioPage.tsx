import { displayError } from '../i18n/error-display'
import { i18next } from '../i18n/instance'
import { useTranslation } from 'react-i18next'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  getFinanceFolio,
  issueFolioInvoice,
  listFolioInvoices,
  voidFolioInvoice,
  type FolioFinanceDetail,
  type InvoiceView,
} from '../features/finance/finance-api'
import { dateTime, money } from '../features/reservation/format'
import { useLocale } from '../i18n/useLocale'
import {
  arEntryLabel,
  financeDirectionLabel,
  financeSourceLabel,
  folioItemDescriptionLabel,
  folioItemLabel,
  folioStatusLabel,
  fundingSourceLabel,
  paymentStatusLabel,
} from '../i18n/business-labels'

export function FinanceFolioPage() {
  const { locale } = useLocale()
  const t = useTranslation('features.finance.finance_messages').t
  const common = useTranslation('common').t
  const id = Number(useParams().id)
  const validId = Number.isSafeInteger(id) && id > 0
  const [detail, setDetail] = useState<FolioFinanceDetail | null>(null)
  const [invoices, setInvoices] = useState<InvoiceView[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)

  const [recipientName, setRecipientName] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [billingAddress, setBillingAddress] = useState('')
  const [taxIdentifier, setTaxIdentifier] = useState('')
  const [voidReasons, setVoidReasons] = useState<Record<number, string>>({})

  useEffect(() => {
    if (!validId) return
    let active = true
    Promise.all([getFinanceFolio(id), listFolioInvoices(id)])
      .then(([folioData, invoiceList]) => {
        if (active) {
          setDetail(folioData)
          setInvoices(invoiceList)
          setError('')
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(displayError(cause, t('pair.folioFailed'), locale))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [id, validId, reload, locale, t])

  const canIssueInvoice = Boolean(
    detail && detail.closedTime != null && detail.status === 1 && Number(detail.balanceAmount) === 0,
  )

  async function handleIssueInvoice(event: React.FormEvent) {
    event.preventDefault()
    if (!detail || !recipientName.trim() || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await issueFolioInvoice(detail.folioId, {
        requestKey: crypto.randomUUID(),
        recipientName: recipientName.trim(),
        recipientEmail: recipientEmail.trim() || null,
        billingAddress: billingAddress.trim() || null,
        taxIdentifier: taxIdentifier.trim() || null,
      })
      setRecipientName('')
      setRecipientEmail('')
      setBillingAddress('')
      setTaxIdentifier('')
      setNotice(t('pair.invoiceIssuedNotice'))
      setReload((value) => value + 1)
    } catch (cause: unknown) {
      setError(displayError(cause, t('pair.invoiceActionFailed'), locale))
    } finally {
      setBusy(false)
    }
  }

  async function handleVoidInvoice(invoiceId: number) {
    const reason = (voidReasons[invoiceId] || '').trim()
    if (!reason || busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await voidFolioInvoice(invoiceId, reason)
      setVoidReasons((prev) => ({ ...prev, [invoiceId]: '' }))
      setNotice(t('pair.invoiceVoidedNotice'))
      setReload((value) => value + 1)
    } catch (cause: unknown) {
      setError(displayError(cause, t('pair.invoiceActionFailed'), locale))
    } finally {
      setBusy(false)
    }
  }

  const currency = detail?.currency || 'CNY'
  return <section>
    <div className="page-heading"><div><p className="kicker">{common('decor.financeFolio')}</p><h2>{i18next.t('label.folio', { ns: 'common', lng: locale })} #{id}</h2></div>
      <div className="actions"><Link to="/finance">{t('pair.backOverview')}</Link><button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1) }}>{t('pair.refresh')}</button></div>
    </div>
    {(!validId || error) && <p className="error-banner" role="alert">{validId ? error : t('pair.invalidFolio')}</p>}
    {notice && <p className="success-banner" role="status">{notice}</p>}
    {validId && loading && <p className="notice">{t('pair.loadingFolio')}</p>}
    {detail && <>
      <article className="panel"><h3>{t('pair.ledgerSummary')}</h3>
        <p><Link to={`/finance/bookings/${detail.bookingId}`}>{i18next.t('label.booking', { ns: 'common', lng: locale })} #{detail.bookingId}</Link> · {i18next.t('label.stay', { ns: 'common', lng: locale })} #{detail.stayId} · {t('pair.currency')} {currency} · {t('pair.status')} {folioStatusLabel(detail.status, locale)}</p>
        <div className="room-board-facts"><span>{t('pair.charges')} {money(detail.totalAmount, currency, locale)}</span><span>{t('pair.payments')} {money(detail.paidAmount, currency, locale)}</span>
          <span>{t('pair.refunds')} {money(detail.refundedAmount, currency, locale)}</span><span>{t('pair.arTransfer')} {money(detail.arTransferredAmount, currency, locale)}</span>
          <strong>{t('pair.serverBalance')} {money(detail.balanceAmount, currency, locale)}</strong></div>
      </article>
      <article className="panel">
        <h3>{t('pair.invoices')}</h3>
        {invoices.length ? invoices.map(({ invoice }) => (
          <div className="record-row" key={invoice.id}>
            <div>
              <strong>{invoice.invoiceNumber} · {invoice.status === 1 ? t('pair.invoiceVoided') : t('pair.invoiceIssued')} · {money(invoice.totalAmount, invoice.currency, locale)}</strong>
              <div><span>{invoice.recipientName}{invoice.recipientEmail ? ` · ${invoice.recipientEmail}` : ''}{invoice.taxIdentifier ? ` · ${invoice.taxIdentifier}` : ''}</span></div>
              <small>{dateTime(invoice.issuedTime, locale)}{invoice.voidReason ? ` · ${invoice.voidReason}` : ''}</small>
            </div>
            {invoice.status === 0 && (
              <div className="actions">
                <input
                  value={voidReasons[invoice.id] || ''}
                  onChange={(event) => setVoidReasons((prev) => ({ ...prev, [invoice.id]: event.target.value }))}
                  placeholder={t('pair.voidReason')}
                  maxLength={500}
                />
                <button
                  type="button"
                  disabled={busy || !(voidReasons[invoice.id] || '').trim()}
                  onClick={() => void handleVoidInvoice(invoice.id)}
                >
                  {t('pair.voidInvoice')}
                </button>
              </div>
            )}
          </div>
        )) : <p className="notice">{t('pair.noInvoices')}</p>}
        {canIssueInvoice ? (
          <form className="operation-form" onSubmit={(event) => void handleIssueInvoice(event)}>
            <label>
              {t('pair.recipientName')}
              <input value={recipientName} onChange={(event) => setRecipientName(event.target.value)} maxLength={120} required />
            </label>
            <label>
              {t('pair.recipientEmail')}
              <input type="email" value={recipientEmail} onChange={(event) => setRecipientEmail(event.target.value)} maxLength={120} />
            </label>
            <label>
              {t('pair.billingAddress')}
              <input value={billingAddress} onChange={(event) => setBillingAddress(event.target.value)} maxLength={500} />
            </label>
            <label>
              {t('pair.taxIdentifier')}
              <input value={taxIdentifier} onChange={(event) => setTaxIdentifier(event.target.value)} maxLength={80} />
            </label>
            <div className="actions">
              <button type="submit" className="primary-button" disabled={busy || !recipientName.trim()}>
                {t('pair.issueInvoice')}
              </button>
            </div>
          </form>
        ) : (
          <p className="notice">{t('pair.invoiceRequiresClosed')}</p>
        )}
      </article>
      <div className="finance-columns"><article className="panel"><h3>{t('pair.charges')}</h3>{detail.charges.length ? detail.charges.map((item) => <div className="record-row" key={item.id}>
        <strong>#{item.id} · {folioItemLabel(item.itemType, locale)} · {money(item.amount, currency, locale)}</strong><span>{folioItemDescriptionLabel(item.itemType, item.description, locale)}</span><small>{t('pair.businessDate')} {item.businessDate}</small>
      </div>) : <p className="notice">{t('pair.noCharges')}</p>}</article>
      <article className="panel"><h3>{t('pair.payments')}</h3>{detail.payments.length ? detail.payments.map((payment) => <div className="record-row" key={payment.id}>
        <strong>#{payment.id} · {fundingSourceLabel(payment.paymentMethod, locale)} · {money(payment.amount, currency, locale)}</strong><small>{paymentStatusLabel(payment.status, locale)} · {payment.businessDate}</small>
      </div>) : <p className="notice">{t('pair.noFolioPayments')}</p>}</article></div>
      <div className="finance-columns"><article className="panel"><h3>{t('pair.refunds')}</h3>{detail.refunds.length ? detail.refunds.map((refund) => <div className="record-row" key={refund.id}>
        <Link to="/finance/refunds">#{refund.id} · {paymentStatusLabel(refund.status, locale)} · {money(refund.amount, currency, locale)}</Link><span>{fundingSourceLabel(refund.destination, locale)} · {refund.reason}</span>
      </div>) : <p className="notice">{t('pair.noRefunds')}</p>}</article>
      <article className="panel"><h3>{t('pair.arTransfer')}</h3>{detail.arEntries.length ? detail.arEntries.map((entry) => <div className="record-row" key={entry.id}>
        <strong>#{entry.id} · {arEntryLabel(entry.entryType, locale)} · {money(entry.amount, entry.currency, locale)}</strong><small>{entry.postingBusinessDate}</small>
      </div>) : <p className="notice">{t('pair.noAr')}</p>}</article></div>
      <article className="panel"><h3>{t('pair.relatedMovements')}</h3>{detail.transactions.length ? detail.transactions.map((transaction) => <div className="record-row" key={transaction.id}>
        <strong>#{transaction.id} · {financeDirectionLabel(transaction.direction, locale)} · {money(transaction.amount, transaction.currency, locale)}</strong><small>{financeSourceLabel(transaction.sourceType, locale)} · {transaction.businessDate}</small>
      </div>) : <p className="notice">{t('pair.noRelatedMovements')}</p>}</article>
    </>}
  </section>
}
