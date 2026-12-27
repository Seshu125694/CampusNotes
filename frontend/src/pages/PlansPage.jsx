import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Crown,
  Sparkles,
  Users,
  ShieldCheck,
  ArrowRight,
  Zap,
  BookOpen,
  CreditCard,
  Smartphone,
  Landmark,
  X,
  Receipt,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { loadRazorpayScript } from '../utils/razorpay';

const PLAN_ICONS = {
  free: BookOpen,
  pro: Crown,
  campus: Users,
};

const PLAN_STYLES = {
  free: {
    card: 'bg-white/95 border-indigo-100',
    strip: 'from-slate-400 to-indigo-400',
    iconBg: 'bg-indigo-50 text-indigo-700',
    btn: 'bg-slate-900 hover:bg-slate-800 text-white',
    badge: 'bg-slate-100 text-slate-700',
  },
  pro: {
    card: 'bg-gradient-to-b from-white via-indigo-50/40 to-violet-50/50 border-indigo-400 ring-2 ring-indigo-500/20 shadow-xl shadow-indigo-500/15',
    strip: 'from-indigo-600 via-violet-600 to-fuchsia-600',
    iconBg: 'bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/30',
    btn: 'bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:from-indigo-700 hover:via-violet-700 hover:to-fuchsia-700 text-white shadow-md shadow-indigo-500/25',
    badge: 'bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white',
  },
  campus: {
    card: 'bg-white/95 border-emerald-200',
    strip: 'from-emerald-500 to-teal-600',
    iconBg: 'bg-emerald-50 text-emerald-700',
    btn: 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white shadow-md shadow-emerald-500/20',
    badge: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
};

export default function PlansPage() {
  const { user, subscription, refreshSubscription } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [plans, setPlans] = useState([]);
  const [razorpayConfig, setRazorpayConfig] = useState({ enabled: true, mode: 'sandbox' });
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [loading, setLoading] = useState(true);
  const [updatingCode, setUpdatingCode] = useState('');
  const [payments, setPayments] = useState([]);

  // Sandbox Razorpay Checkout modal state (used when live keys are not yet configured)
  const [sandboxOrder, setSandboxOrder] = useState(null);
  const [sandboxMethod, setSandboxMethod] = useState('upi');
  const [verifyingSandbox, setVerifyingSandbox] = useState(false);

  const loadPayments = useCallback(async () => {
    if (!user) {
      setPayments([]);
      return;
    }
    try {
      const res = await api.get('/auth/payments');
      setPayments(res.payments || []);
    } catch {
      // Ignore
    }
  }, [user]);

  useEffect(() => {
    api
      .get('/auth/plans')
      .then((res) => {
        setPlans(res.plans || []);
        if (res.razorpay) setRazorpayConfig(res.razorpay);
      })
      .catch((err) => showToast(err.message || 'Could not load plans', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleSelectPlan = async (planCode, cycleOverride = null) => {
    const selectedCycle = cycleOverride || billingCycle;
    setUpdatingCode(planCode);
    try {
      // Free Starter needs no payment
      if (planCode === 'free') {
        if (!user) {
          navigate('/auth?mode=register&plan=free');
          return;
        }
        const res = await api.post('/auth/subscription', { planCode: 'free', billingCycle: selectedCycle });
        await refreshSubscription();
        showToast(res.message || 'Switched to Free Starter plan.');
        return;
      }

      // Paid plans: Guest checkout (payment BEFORE account creation) vs Existing Student checkout
      const orderEndpoint = user ? '/auth/razorpay/order' : '/auth/razorpay/guest-order';
      const verifyEndpoint = user ? '/auth/razorpay/verify' : '/auth/razorpay/guest-verify';
      const order = await api.post(orderEndpoint, { planCode, billingCycle: selectedCycle });

      if (order.mode === 'live' && order.keyId) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Could not load Razorpay Checkout. Check your internet connection.');
        }

        const rzp = new window.Razorpay({
          key: order.keyId,
          amount: order.amount,
          currency: order.currency,
          name: 'CampusNotes',
          description: `${order.planName} (${order.billingCycle})`,
          order_id: order.orderId,
          prefill: user
            ? { name: user.fullName || '', email: user.email || '' }
            : undefined,
          theme: { color: '#4F46E5' },
          handler: async (response) => {
            try {
              const verifyRes = await api.post(verifyEndpoint, {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });
              if (!user) {
                const payload = {
                  planCode: verifyRes.planCode,
                  billingCycle: verifyRes.billingCycle,
                  paymentOrderId: verifyRes.paymentOrderId,
                  paymentToken: verifyRes.paymentToken,
                  amountInr: verifyRes.amountInr,
                };
                sessionStorage.setItem('campusnotes_verified_payment', JSON.stringify(payload));
                showToast('Payment verified! Now create your student account.');
                navigate(
                  `/auth?mode=register&plan=${encodeURIComponent(payload.planCode)}&cycle=${encodeURIComponent(
                    payload.billingCycle
                  )}&paymentOrderId=${encodeURIComponent(payload.paymentOrderId)}&paymentToken=${encodeURIComponent(
                    payload.paymentToken
                  )}`
                );
                return;
              }
              await refreshSubscription();
              await loadPayments();
              showToast(verifyRes.message || 'Razorpay payment verified!');
            } catch (err) {
              showToast(err.message || 'Payment verification failed', 'error');
            } finally {
              setUpdatingCode('');
            }
          },
          modal: {
            ondismiss: () => setUpdatingCode(''),
          },
        });
        rzp.open();
        return;
      }

      // Open interactive Razorpay Test Checkout modal when live keys aren't configured yet
      setSandboxOrder({ ...order, isGuest: !user });
    } catch (err) {
      showToast(err.message || 'Could not start Razorpay checkout', 'error');
    } finally {
      setUpdatingCode('');
    }
  };

  const handleConfirmSandboxPayment = async () => {
    if (!sandboxOrder) return;
    setVerifyingSandbox(true);
    try {
      const verifyEndpoint = sandboxOrder.isGuest ? '/auth/razorpay/guest-verify' : '/auth/razorpay/verify';
      const verifyRes = await api.post(verifyEndpoint, {
        razorpay_order_id: sandboxOrder.orderId,
        sandboxApprove: true,
      });

      if (sandboxOrder.isGuest) {
        const payload = {
          planCode: verifyRes.planCode,
          billingCycle: verifyRes.billingCycle,
          paymentOrderId: verifyRes.paymentOrderId,
          paymentToken: verifyRes.paymentToken,
          amountInr: verifyRes.amountInr,
        };
        sessionStorage.setItem('campusnotes_verified_payment', JSON.stringify(payload));
        showToast('Payment verified! Now complete your account registration.');
        setSandboxOrder(null);
        navigate(
          `/auth?mode=register&plan=${encodeURIComponent(payload.planCode)}&cycle=${encodeURIComponent(
            payload.billingCycle
          )}&paymentOrderId=${encodeURIComponent(payload.paymentOrderId)}&paymentToken=${encodeURIComponent(
            payload.paymentToken
          )}`
        );
        return;
      }

      await refreshSubscription();
      await loadPayments();
      showToast(verifyRes.message || 'Payment verified & subscription activated!');
      setSandboxOrder(null);
    } catch (err) {
      showToast(err.message || 'Payment confirmation failed', 'error');
    } finally {
      setVerifyingSandbox(false);
    }
  };

  const activeCode = subscription?.planCode || 'free';
  const activeCycle = subscription?.billingCycle || 'monthly';
  const isOnHold = Boolean(user && subscription?.onHold);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Hero Banner */}
      <div className="relative overflow-hidden bg-gradient-to-br from-indigo-900 via-violet-800 to-fuchsia-700 text-white rounded-3xl p-8 sm:p-12 text-center shadow-xl shadow-indigo-900/15 animate-fade-up">
        <div className="pointer-events-none absolute -top-20 -left-16 w-64 h-64 rounded-full bg-cyan-400/20 blur-3xl animate-float-slow" />
        <div className="pointer-events-none absolute -bottom-20 -right-12 w-72 h-72 rounded-full bg-amber-400/20 blur-3xl animate-float-reverse" />

        <div className="relative max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 border border-white/25 text-xs font-bold text-amber-200 mb-4">
            <CreditCard className="w-3.5 h-3.5 text-amber-300" />
            Free &amp; Razorpay Subscription Plans
          </div>
          <h1 className="font-editorial text-3xl sm:text-5xl font-bold leading-tight">
            Choose the right plan for your academic journey
          </h1>
          <p className="text-indigo-100 mt-3 text-sm sm:text-base max-w-2xl mx-auto">
            Pay securely with <strong>Razorpay</strong> (UPI, Google Pay, PhonePe, Cards &amp; Netbanking) or stay on Free Starter forever.
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="mt-7 inline-flex items-center p-1.5 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-5 py-2 rounded-xl text-xs font-bold transition-all ${
                billingCycle === 'monthly' ? 'bg-white text-indigo-900 shadow-sm' : 'text-white hover:bg-white/10'
              }`}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`px-5 py-2 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5 ${
                billingCycle === 'yearly' ? 'bg-white text-indigo-900 shadow-sm' : 'text-white hover:bg-white/10'
              }`}
            >
              Yearly Billing
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                Save 33%
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Payment Hold Banner (Step 3) */}
      {isOnHold && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div>
            <p className="text-sm font-extrabold text-amber-900">
              ⚠️ Payment Required — Your {subscription.planName} Plan Is On Hold
            </p>
            <p className="text-xs text-amber-800 mt-1 leading-relaxed">
              No verified Razorpay payment was found for your upgraded plan. Complete the ₹
              {Number(subscription.requiredAmountInr || 499).toLocaleString('en-IN')} payment below to restore full access.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleSelectPlan(subscription.planCode, subscription.billingCycle || 'monthly')}
            className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <CreditCard className="w-4 h-4" />
            Pay ₹{Number(subscription.requiredAmountInr || 499).toLocaleString('en-IN')} Now
          </button>
        </div>
      )}

      {/* Pricing Cards */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-96 bg-white/80 rounded-3xl border border-indigo-100 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => {
            const Icon = PLAN_ICONS[plan.code] || BookOpen;
            const style = PLAN_STYLES[plan.code] || PLAN_STYLES.free;
            const price = billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice;
            const isCurrent = Boolean(user && activeCode === plan.code && activeCycle === billingCycle);
            const isVerifiedCurrent = isCurrent && (plan.code === 'free' || Boolean(subscription?.paymentVerified && !subscription?.onHold));
            const isPaid = plan.code !== 'free';

            return (
              <div
                key={plan.code}
                className={`rounded-3xl border overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-1 ${style.card}`}
              >
                <div className={`h-2 w-full bg-gradient-to-r ${style.strip}`} />
                <div className="p-7 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${style.iconBg}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className={`text-[11px] font-extrabold px-3 py-1 rounded-full ${style.badge}`}>
                      {isVerifiedCurrent
                        ? isPaid
                          ? '✓ Paid & Active'
                          : '✓ Current Plan'
                        : isCurrent && subscription?.onHold
                        ? '⚠ Payment On Hold'
                        : plan.badge}
                    </span>
                  </div>

                  <h2 className="font-editorial text-2xl font-bold text-slate-900">{plan.name}</h2>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{plan.tagline}</p>

                  <div className="mt-5 pb-5 border-b border-slate-100">
                    <div className="flex items-baseline gap-1">
                      <span className="text-4xl font-extrabold text-slate-900">
                        {price === 0 ? '₹0' : `₹${price.toLocaleString('en-IN')}`}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        / {billingCycle === 'yearly' ? 'year' : 'month'}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                      {price === 0
                        ? 'No payment required'
                        : 'UPI, Cards & Netbanking via Razorpay'}
                    </p>
                  </div>

                  <ul className="mt-5 space-y-2.5 flex-1">
                    {(plan.features || []).map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    disabled={isVerifiedCurrent || updatingCode === plan.code}
                    onClick={() => handleSelectPlan(plan.code)}
                    className={`mt-7 w-full py-3 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60 ${style.btn}`}
                  >
                    {isVerifiedCurrent ? (
                      isPaid ? 'Already Paid & Verified' : 'Active on Your Account'
                    ) : updatingCode === plan.code ? (
                      'Opening Razorpay…'
                    ) : isCurrent && subscription?.onHold ? (
                      <>
                        <CreditCard className="w-4 h-4" />
                        Complete ₹{price.toLocaleString('en-IN')} Payment
                      </>
                    ) : !user ? (
                      <>
                        {isPaid ? `Pay ₹${price.toLocaleString('en-IN')} First, Then Join` : `Join Now — ${plan.name}`}
                        <ArrowRight className="w-4 h-4" />
                      </>
                    ) : isPaid ? (
                      <>
                        <CreditCard className="w-4 h-4" />
                        Pay ₹{price.toLocaleString('en-IN')} with Razorpay
                      </>
                    ) : (
                      <>
                        Switch to Free Starter
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Razorpay Payment History (when signed in) */}
      {user && payments.length > 0 && (
        <div className="bg-white/95 border border-indigo-100 rounded-3xl overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-indigo-50 bg-gradient-to-r from-indigo-50 to-emerald-50 flex items-center justify-between gap-2">
            <h3 className="font-editorial text-xl font-bold text-indigo-950 inline-flex items-center gap-2">
              <Receipt className="w-5 h-5 text-indigo-600" />
              Your Razorpay Payments &amp; Receipts
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-100 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Order ID</th>
                  <th className="px-5 py-3">Plan</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Mode</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3 font-code text-xs text-slate-700">{p.razorpay_order_id}</td>
                    <td className="px-5 py-3 font-semibold uppercase text-indigo-700">
                      {p.plan_code} ({p.billing_cycle})
                    </td>
                    <td className="px-5 py-3 font-bold text-slate-900">₹{Number(p.amount_inr).toLocaleString('en-IN')}</td>
                    <td className="px-5 py-3 uppercase text-[11px] font-bold text-slate-500">{p.mode}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                          p.status === 'paid'
                            ? 'bg-emerald-50 text-emerald-700'
                            : p.status === 'failed'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">
                      {new Date(p.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Comparison Table */}
      <div className="bg-white/95 border border-indigo-100 rounded-3xl overflow-hidden shadow-sm">
        <div className="px-6 py-4 border-b border-indigo-50 bg-gradient-to-r from-indigo-50 to-fuchsia-50 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-editorial text-2xl font-bold text-indigo-950">Compare Plan Modes</h3>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Secured by Razorpay Checkout &amp; HTTPS
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-100 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-6 py-3.5">Capability</th>
                <th className="px-6 py-3.5">Free Starter</th>
                <th className="px-6 py-3.5 text-indigo-700">Pro Student</th>
                <th className="px-6 py-3.5 text-emerald-700">Campus Plus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              <tr>
                <td className="px-6 py-3.5 font-semibold text-slate-800">Monthly Uploads</td>
                <td className="px-6 py-3.5 text-slate-600">Up to 5 / month</td>
                <td className="px-6 py-3.5 font-bold text-indigo-700">Unlimited</td>
                <td className="px-6 py-3.5 font-bold text-emerald-700">Unlimited (Team)</td>
              </tr>
              <tr>
                <td className="px-6 py-3.5 font-semibold text-slate-800">Study Folders &amp; Exam Planner</td>
                <td className="px-6 py-3.5 text-slate-600">3 Folders</td>
                <td className="px-6 py-3.5 font-bold text-indigo-700">Unlimited</td>
                <td className="px-6 py-3.5 font-bold text-emerald-700">Unlimited + Shared</td>
              </tr>
              <tr>
                <td className="px-6 py-3.5 font-semibold text-slate-800">AI Study Studio</td>
                <td className="px-6 py-3.5 text-slate-600">Standard</td>
                <td className="px-6 py-3.5 font-bold text-indigo-700">Priority + Timed Quizzes</td>
                <td className="px-6 py-3.5 font-bold text-emerald-700">Unlimited Team AI</td>
              </tr>
              <tr>
                <td className="px-6 py-3.5 font-semibold text-slate-800">Offline Study Tools &amp; PDFs</td>
                <td className="px-6 py-3.5 text-emerald-700 font-semibold">Included</td>
                <td className="px-6 py-3.5 text-emerald-700 font-semibold">Included</td>
                <td className="px-6 py-3.5 text-emerald-700 font-semibold">Included</td>
              </tr>
              <tr>
                <td className="px-6 py-3.5 font-semibold text-slate-800">Admin CSV Exports &amp; Audit Logs</td>
                <td className="px-6 py-3.5 text-slate-400">—</td>
                <td className="px-6 py-3.5 text-slate-400">—</td>
                <td className="px-6 py-3.5 font-bold text-emerald-700">Included</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Razorpay Status Notice */}
      <div className="bg-indigo-50/80 border border-indigo-100 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Zap className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-700 leading-relaxed">
            <strong>
              Razorpay Status: {razorpayConfig.mode === 'live' ? 'Live Gateway Connected' : 'Sandbox Test Mode'}.
            </strong>{' '}
            {razorpayConfig.mode === 'live'
              ? 'All paid subscriptions are processed directly through Razorpay Checkout with HMAC-SHA256 verification.'
              : 'Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Render Environment variables to charge real UPI/Cards.'}
          </p>
        </div>
        {!user && (
          <Link
            to="/auth?mode=register"
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white text-xs font-bold shrink-0"
          >
            Join Now Free →
          </Link>
        )}
      </div>

      {/* Sandbox Razorpay Checkout Modal */}
      {sandboxOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-indigo-100 w-full max-w-md overflow-hidden animate-fade-up">
            <div className="bg-gradient-to-r from-[#0C2340] to-indigo-700 text-white p-5 flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-cyan-200 font-bold">
                  Razorpay Test Checkout
                </p>
                <h3 className="font-editorial text-xl font-bold mt-0.5">
                  {sandboxOrder.planName} ({sandboxOrder.billingCycle})
                </h3>
                <p className="text-xs text-indigo-100 font-code mt-0.5">
                  Order: {sandboxOrder.orderId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSandboxOrder(null)}
                className="p-1.5 rounded-lg hover:bg-white/15"
                aria-label="Close checkout"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-indigo-50 border border-indigo-100">
                <span className="text-xs font-bold text-indigo-900">Amount Payable</span>
                <span className="text-2xl font-extrabold text-indigo-950">
                  ₹{Number(sandboxOrder.amountInr).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Choose Payment Method
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'upi', label: 'UPI / QR', icon: Smartphone },
                    { id: 'card', label: 'Card', icon: CreditCard },
                    { id: 'netbanking', label: 'Netbanking', icon: Landmark },
                  ].map((m) => {
                    const MIcon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSandboxMethod(m.id)}
                        className={`p-3 rounded-xl border text-xs font-bold flex flex-col items-center gap-1.5 transition-all ${
                          sandboxMethod === m.id
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <MIcon className="w-4 h-4" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 leading-relaxed">
                <strong>Sandbox Mode:</strong> No real money will be charged. Add{' '}
                <code className="font-code">RAZORPAY_KEY_ID</code> &amp;{' '}
                <code className="font-code">RAZORPAY_KEY_SECRET</code> on Render to switch to live Razorpay Checkout.
              </p>

              <button
                type="button"
                disabled={verifyingSandbox}
                onClick={handleConfirmSandboxPayment}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-emerald-600 text-white text-sm font-bold hover:opacity-95 shadow-lg transition-all active:scale-95 disabled:opacity-60"
              >
                {verifyingSandbox
                  ? 'Verifying Payment…'
                  : `Pay ₹${Number(sandboxOrder.amountInr).toLocaleString('en-IN')} (${sandboxMethod.toUpperCase()})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
