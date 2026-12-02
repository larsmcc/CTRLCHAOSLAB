// CTRLCHAOS LAB site worker.
// Serves the site's files, and emails contact-form messages to MAIL_TO through Resend.
// Needs two settings in Cloudflare: RESEND_API_KEY (secret) and MAIL_TO.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isForm =
      request.method === "POST" &&
      (url.pathname === "/" || url.pathname === "/api/contact");

    if (!isForm) {
      // The page asks for images/<file>, but the image files sit at the top of the repo.
      if (url.pathname.startsWith("/images/")) {
        const fixed = new URL(request.url);
        fixed.pathname = url.pathname.slice("/images".length);
        return env.ASSETS.fetch(new Request(fixed.toString(), request));
      }
      return env.ASSETS.fetch(request);
    }

    let data;
    try {
      data = await request.formData();
    } catch (e) {
      return reply(400, "Bad request");
    }
    const field = (k, max) => String(data.get(k) || "").trim().slice(0, max);

    // Spam trap: real people never fill this hidden field.
    if (field("bot-field", 200)) return reply(200, "OK");

    const name = field("name", 200);
    const email = field("email", 200);
    const subject = field("subject", 200);
    const message = field("message", 5000);
    if (!email || !message) return reply(400, "Missing email or message");
    if (!env.RESEND_API_KEY || !env.MAIL_TO) return reply(500, "Form not configured");

    const text =
      "Name: " + name + "\n" +
      "Email: " + email + "\n" +
      (subject ? "Subject: " + subject + "\n" : "") +
      "\n" + message;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Controlled Chaos Lab website <hello@ctrlchaoslab.com>",
        to: [env.MAIL_TO],
        reply_to: email,
        subject: "New message from " + (name || email) + " (ctrlchaoslab.com)",
        text: text,
      }),
    });

    if (!res.ok) return reply(502, "Email failed to send");
    return reply(200, "OK");
  },
};

function reply(status, msg) {
  return new Response(JSON.stringify({ ok: status === 200, message: msg }), {
    status: status,
    headers: { "Content-Type": "application/json" },
  });
}
