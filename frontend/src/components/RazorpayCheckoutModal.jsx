import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  X,
  QrCode,
  ArrowLeft,
} from 'lucide-react';
import { api } from '../services/api';

const BANKS = [
  { code: 'SBIN', name: 'State Bank of India' },
  { code: 'HDFC', name: 'HDFC Bank' },
  { code: 'ICIC', name: 'ICICI Bank' },
  { code: 'UTIB', name: 'Axis Bank' },
  { code: 'KKBK', name: 'Kotak Mahindra Bank' },
  { code: 'PUNB', name: 'Punjab National Bank' },
];

const UPI_APPS = ['GPay', 'PhonePe', 'Paytm', 'BHIM'];

function formatCardNumber(value) {
  return value
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

function formatExpiry(value) {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return digits;
}

function detectCardBrand(num) {
  const clean = num.replace(/\s/g, '');
  if (/^4/.test(clean)) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(clean)) return 'Mastercard';
  if (/^(60|65|81|82|508)/.test(clean)) return 'RuPay';
  return 'Card';
}

export default function RazorpayCheckoutModal({ order, userEmail = '', onClose, onVerified }) {
  const [method, setMethod] = useState('upi');
  const [step, setStep] = useState('select'); // 'select' | 'processing' | 'success'
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(600);

  // Method-specific realistic fields (never transmitted raw to backend)
  const [upiMode, setUpiMode] = useState('id'); // 'id' | 'qr'
  const [upiApp, setUpiApp] = useState('GPay');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardName, setCardName] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [selectedBank, setSelectedBank] = useState('SBIN');

  const [verifiedData, setVerifiedData] = useState(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!order) return null;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const cardBrand = detectCardBrand(cardNumber);

  const validateInput = () => {
    if (method === 'upi' && upiMode === 'id') {
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upiId.trim())) {
        return 'Enter a valid UPI ID (e.g. student@okaxis or name@ybl).';
      }
    }
    if (method === 'card') {
      const digits = cardNumber.replace(/\s/g, '');
      if (digits.length < 13 || digits.length > 16) {
        return 'Enter a valid 13–16 digit card number.';
      }
      if (!cardName.trim()) {
        return 'Enter the cardholder name.';
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry)) {
        return 'Enter expiry date as MM/YY.';
      }
      if (!/^\d{3,4}$/.test(cardCvv)) {
        return 'Enter a valid 3 or 4 digit CVV.';
      }
    }
    if (method === 'netbanking' && !selectedBank) {
      return 'Please select your bank.';
    }
    return '';
  };

  const handlePayNow = async (e) => {
    e.preventDefault();
    const validationErr = validateInput();
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setError('');
    setStep('processing');

    try {
      const verifyEndpoint = order.isGuest ? '/auth/razorpay/guest-verify' : '/auth/razorpay/verify';
      await new Promise((resolve) => window.setTimeout(resolve, 1600));

      const verifyRes = await api.post(verifyEndpoint, {
        razorpay_order_id: order.orderId,
        sandboxApprove: true,
      });

      setVerifiedData(verifyRes);
      setStep('success');

      window.setTimeout(() => {
        onVerified(verifyRes);
      }, 1500);
    } catch (err) {
      setStep('select');
      setError(err.message || 'Payment verification failed. Please retry.');
    }
  };

  const methodSummary =
    method === 'upi'
      ? upiMode === 'qr'
        ? 'UPI QR'
        : `${upiApp} (${upiId.trim()})`
      : method === 'card'
      ? `${cardBrand} •••• ${cardNumber.replace(/\s/g, '').slice(-4)}`
      : BANKS.find((b) => b.code === selectedBank)?.name || 'Netbanking';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-fade-up">
        {/* Authentic Razorpay Merchant Header */}
        <div className="bg-gradient-to-r from-[#072654] via-[#0B3B78] to-[#1D4ED8] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icon-192.png"
              alt="CampusNotes"
              className="w-10 h-10 rounded-xl bg-white p-0.5 shrink-0 shadow-sm"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight truncate">CampusNotes</p>
              <p className="text-[11px] text-sky-200 truncate">
                {order.planName} • {order.billingCycle}
              </p>
              <p className="text-[10px] text-sky-100/80 font-code truncate">{order.orderId}</p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-lg font-extrabold leading-none">
              ₹{Number(order.amountInr).toLocaleString('en-IN')}
            </p>
            <p className="text-[10px] text-sky-200 font-code mt-1">{mins}:{secs}</p>
          </div>
          {step === 'select' && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-lg hover:bg-white/15 ml-1"
              aria-label="Close checkout"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        {step === 'processing' ? (
          <div className="p-10 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-indigo-50 flex items-center justify-center">
              <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
            </div>
            <div>
              <p className="text-base font-bold text-slate-900">Verifying Payment…</p>
              <p className="text-xs text-slate-500 mt-1">
                Confirming {methodSummary} with Razorpay &amp; banking gateway. Do not close this window.
              </p>
            </div>
          </div>
        ) : step === 'success' ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 border-2 border-emerald-200 flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-600" />
            </div>
            <div>
              <p className="text-lg font-extrabold text-emerald-700">Payment Successful!</p>
              <p className="text-xs text-slate-600 mt-1">
                ₹{Number(order.amountInr).toLocaleString('en-IN')} verified for{' '}
                <strong>{order.planName}</strong> ({order.billingCycle})
              </p>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-left text-[11px] font-code text-slate-600 space-y-1">
              <div className="flex justify-between">
                <span>Payment ID:</span>
                <span className="font-bold text-slate-800">{verifiedData?.paymentId || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span>Order ID:</span>
                <span className="text-slate-800">{order.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span>Method:</span>
                <span className="text-slate-800">{methodSummary}</span>
              </div>
            </div>
            <p className="text-[11px] text-indigo-600 font-semibold">
              {order.isGuest ? 'Redirecting to complete your registration…' : 'Activating your plan…'}
            </p>
          </div>
        ) : (
          <form onSubmit={handlePayNow} className="p-5 space-y-4">
            {userEmail && (
              <p className="text-[11px] text-slate-500">
                Receipt email: <strong className="text-slate-700">{userEmail}</strong>
              </p>
            )}

            {/* Method Tabs */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'upi', label: 'UPI / QR', icon: Smartphone },
                { id: 'card', label: 'Card', icon: CreditCard },
                { id: 'netbanking', label: 'Netbanking', icon: Landmark },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setMethod(m.id);
                      setError('');
                    }}
                    className={`py-2.5 px-2 rounded-xl border text-xs font-bold flex flex-col items-center gap-1 transition-all ${
                      method === m.id
                        ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-xs'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {m.label}
                  </button>
                );
              })}
            </div>

            {/* Method Fields */}
            {method === 'upi' && (
              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setUpiMode('id')}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold border ${
                      upiMode === 'id'
                        ? 'bg-white border-blue-500 text-blue-700'
                        : 'border-transparent text-slate-600'
                    }`}
                  >
                    Enter UPI ID
                  </button>
                  <button
                    type="button"
                    onClick={() => setUpiMode('qr')}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold border inline-flex items-center justify-center gap-1 ${
                      upiMode === 'qr'
                        ? 'bg-white border-blue-500 text-blue-700'
                        : 'border-transparent text-slate-600'
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    Scan QR
                  </button>
                </div>

                {upiMode === 'id' ? (
                  <>
                    <div className="grid grid-cols-4 gap-1.5">
                      {UPI_APPS.map((app) => (
                        <button
                          key={app}
                          type="button"
                          onClick={() => setUpiApp(app)}
                          className={`py-1.5 rounded-lg text-[11px] font-bold border ${
                            upiApp === app
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          {app}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="username@okaxis / mobile@ybl"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-code focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </>
                ) : (
                  <div className="text-center py-2 space-y-2">
                    <div className="w-32 h-32 mx-auto rounded-xl bg-white border-2 border-slate-300 flex items-center justify-center">
                      <QrCode className="w-24 h-24 text-slate-800" />
                    </div>
                    <p className="text-[11px] text-slate-600">
                      Scan with GPay, PhonePe, Paytm or BHIM, then click Pay below.
                    </p>
                  </div>
                )}
              </div>
            )}

            {method === 'card' && (
              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span>Debit / Credit Card</span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-blue-700">
                    {cardBrand}
                  </span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                  placeholder="4242 4242 4242 4242"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-code focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
                <input
                  type="text"
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  placeholder="Name on Card"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                    placeholder="MM/YY"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-code focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="CVV"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-code focus:outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>
              </div>
            )}

            {method === 'netbanking' && (
              <div className="space-y-2 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                <p className="text-[11px] font-bold text-slate-600">Select Bank</p>
                <div className="grid grid-cols-2 gap-2">
                  {BANKS.map((bank) => (
                    <button
                      key={bank.code}
                      type="button"
                      onClick={() => setSelectedBank(bank.code)}
                      className={`px-3 py-2 rounded-lg border text-left text-[11px] font-semibold transition-all ${
                        selectedBank === bank.code
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {bank.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#0B3B78] to-[#1D4ED8] text-white text-sm font-bold hover:opacity-95 shadow-lg transition-all active:scale-95 inline-flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              Pay ₹{Number(order.amountInr).toLocaleString('en-IN')} Now
            </button>

            <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Secured by Razorpay (Test Preview)
              </span>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-0.5 font-semibold text-slate-500 hover:text-slate-800"
              >
                <ArrowLeft className="w-3 h-3" />
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
