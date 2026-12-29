import { api } from "./api";

function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = resolve;
    script.onerror = () => reject(new Error("Could not load online checkout."));
    document.head.appendChild(script);
  });
}

export async function checkout(appointment, user) {
  const appointmentId = appointment._id;
  let submitted = false;
  try {
    await loadCheckout();
    const order = await api("payment/create-order", { appointmentId });
    const receipt = await new Promise((resolve, reject) => {
      const widget = new window.Razorpay({
        key: order.key,
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        name: "MedBook",
        description:
          "Consultation · " +
          appointment.date +
          " " +
          appointment.slotTime +
          " IST",
        prefill: { name: user.name, email: user.email },
        theme: { color: "#00877b" },
        handler: (result) => {
          submitted = true;
          resolve(result);
        },
        modal: { ondismiss: () => reject(new Error("Checkout closed.")) },
      });
      widget.open();
    });
    await api("payment/verify", { ...receipt, appointmentId });
  } catch (e) {
    // Never erase a potentially successful payment when verification is interrupted.
    if (submitted)
      throw new Error(
        "Payment needs verification. Contact reception with your payment reference before paying again.",
      );
    try {
      await api("payment/revert", { appointmentId });
    } catch {
      throw new Error(
        "Could not confirm checkout status. Check My appointments before booking again.",
      );
    }
    throw new Error(e.message + " Your reservation was released.");
  }
}
