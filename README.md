# Socmed-Boost — starter dashboard

A responsive SMM dashboard foundation built with Next.js App Router, TypeScript, and Tailwind CSS. The interface uses fictional sample data and PHP currency.

## Requirements
- Node.js 20.9 or newer
- npm

## Run locally
```bash
npm install
npm run dev
```
Open http://localhost:3000.

## Production build
```bash
npm run build
npm start
```

## Included pages
- Dashboard — sample metrics, order chart, quick actions, recent orders
- New Order — platform/service selector, quantity and estimated charge
- Services — searchable and filterable sample service catalogue
- Order History — sample order list and status filters
- Add Funds — wallet preview and payment-method placeholder
- Support — ticket form placeholder
- Account Settings — sample profile and preferences

## Demo-only boundaries
No real authentication, database, payments, wallet updates, provider/API calls, order submission, or support-ticket persistence are implemented. Buttons that imply an action show a demo notice only. All displayed account, order, balance, and service information is fictional.

## Project structure
- `app/` — Next.js routes, layout, global styles
- `components/` — reserved for reusable UI components
- `lib/data.ts` — fictional service and order data, PHP formatter

## Next development phase
Connect a database and server-side API, implement authentication and roles, then integrate payment and SMM providers only after credentials, business rules, and security requirements are defined.
