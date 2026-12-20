Applied migration `public_submit_lead` (Dec 10): adds `city` and `topic` to `leads`, and a
`submit_lead(...)` function the public publishable key may call. It validates input, ignores the
honeypot, limits floods (5 per email/phone per hour) and only inserts. The public key still
cannot read any table.
