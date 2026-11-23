const { normalizeEmail } = require("./strings");

function formatCurrency(amount, currency = "MXN") {
    return new Intl.NumberFormat("es-MX", { style: "currency", currency }).format(amount);
}

function maskEmail(email) {
    const [user, domain] = normalizeEmail(email).split("@");
    return user.slice(0, 2) + "***@" + domain;
}

function toTitleCase(text) {
    return text.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

module.exports = { formatCurrency, maskEmail, toTitleCase };
