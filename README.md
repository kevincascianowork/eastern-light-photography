# Long Island Photo Co.
Responsive static first version for Cloudflare Pages. Build command: npm run build; output: dist. Alternatively serve the repository root directly. No third-party dependencies. Placeholder imagery is sourced from Unsplash and described as illustrative, not original portfolio work. Replace with approved original photographs. 

## Inquiry email
The contact form posts to the Cloudflare Pages Function `/api/inquiry` and sends only to inquiry@longislandphotoco.com using Cloudflare Email Sending REST API. Configure Email Sending for the domain, verify inquiry@longislandphotoco.com as a destination (required on Free), and set production Pages environment secrets `CF_ACCOUNT_ID` and `CF_EMAIL_API_TOKEN` (Email Sending: Edit only). Redeploy; test actual delivery. Do not commit secrets. If sending is unavailable the form retains the inquiry and offers an explicit mailto link.
