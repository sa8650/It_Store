/**
 * The emails the site sends. Staff can change the subject, heading and closing note of each one in
 * Store Console, Email Templates. Locked emails are needed for accounts and cannot be turned off.
 */
export const EMAIL_TEMPLATES = {
  verifyEmail: { label: "Account code", when: "When someone creates an account or confirms an email address.", locked: true },
  resetPassword: { label: "Password reset code", when: "When someone asks to reset a password.", locked: true },
  passwordChanged: { label: "Password changed", when: "After a password is changed.", locked: true },
  test: { label: "Test email", when: "Sent from Email Templates or Email configuration to check the connection.", locked: true },
  orderPlaced: { label: "Order received (customer)", when: "When a customer places an order.", locked: false },
  orderUpdate: { label: "Order update (customer)", when: "When an order changes status, or a payment is checked.", locked: false },
  newOrder: { label: "New order (store)", when: "When an order arrives for the store.", locked: false },
  ticketReply: { label: "Support reply (customer)", when: "When staff answer a support ticket.", locked: false },
} as const;

export type EmailTemplateKey = keyof typeof EMAIL_TEMPLATES;
export const EMAIL_TEMPLATE_KEYS = Object.keys(EMAIL_TEMPLATES) as EmailTemplateKey[];
/** The only placeholder allowed in edited text. It is replaced with the site name when the email is sent. */
export const EMAIL_PLACEHOLDER = "{{siteName}}";
