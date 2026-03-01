# Internal CRM (Shoe Brand)

## 1. Project Description
Internal CRM system for managing orders, customers, inventory, and production for a shoe brand.
Integrates with WooCommerce for order ingestion and Nova Poshta for shipping logistics.
Built as a monolithic full-stack application (React frontend + Node.js/Express backend) deployed on Render.

## 2. Architecture

### Frontend
- **Framework**: React 18 + Vite
- **Styling**: Tailwind CSS
- **State Management**: Local component state + API fetching (custom hooks/stores)
- **Routing**: React Router
- **Entry Point**: `src/main.tsx` -> `src/App.tsx`

### Backend
- **Runtime**: Node.js
- **Server**: Express (`server.ts`)
- **API**: RESTful endpoints (`/api/*`)
- **Middleware**: Vite middleware for dev, static serving for prod.

### Storage
- **Mechanism**: JSON-based Key-Value store (`kv_store` table in PostgreSQL via `src/dataStore.ts`).
- **Keys**:
    - `orders`: Array of Order objects
    - `customers`: Array of Customer objects
    - `reservations`: Array of Reservation objects
    - `products`: Cached WooCommerce products
    - `bank_transactions`: Monobank statements
    - `production_orders`: Internal production tracking

## 3. Business Logic & Data Model

### Order (`Order` interface)
The central entity.
- **`items`**: Array of `OrderItem`. **CRITICAL**: Must never be undefined.
- **`customerId`**: Link to `Customer`. **CRITICAL**: Must always exist.
- **`reservationIds`**: Array of strings linking to `Reservation`.
- **`paymentIds`**: Array of strings linking to `BankTransaction`.
- **`productionIds`**: Array of strings linking to `ProductionOrder`.
- **`returnIds`**: Array of strings linking to `Return`.

### Document Web ("Павутина")
- **Order** is the hub.
- **Customer** is created/linked automatically upon Order ingestion.
- **Reservations** are auto-created for each Order Item to track stock deduction.
- **Payments** are manually or automatically linked to Orders.
- **Production** orders are created when stock is insufficient.

## 4. Data Flow: WooCommerce Ingestion

### Sync (`/api/woo/sync/orders`) & Webhook (`/api/webhooks/woocommerce/order`)
1.  **Fetch/Receive**: Raw WooCommerce JSON.
2.  **Map**: Convert to internal `Order` structure (`mapWooOrder`).
3.  **Merge**: If order exists, update fields but preserve local CRM flags (`crmEdited`).
4.  **Normalize**: Ensure `items`, `reservationIds`, etc. are arrays (`normalizeOrder`).
5.  **Customer Link**:
    - Check `ensureCustomerExists(order)`.
    - Search by phone/email.
    - If not found -> Create new Customer -> Link `customerId`.
6.  **Reservation Creation**:
    - Check `createReservationsFromOrder(order)`.
    - For each item, if no active reservation exists -> Create `Reservation` -> Link `reservationId`.
7.  **Persist**: Save `orders`, `customers`, `reservations` to storage.

## 5. Nova Poshta Integration
- **Proxy**: `/api/np/proxy` endpoint forwards requests to Nova Poshta API.
- **Secrets**: API Key stored in `secrets_store` (encrypted).
- **Caching**: Cities and Warehouses cached in `cache_store` to reduce API calls.
- **Functionality**: TTN creation, label printing (PDF), status tracking.

## 6. Stability Rules
1.  **Data Integrity**:
    - `order.items` MUST be an array `[]`.
    - `order.reservationIds` MUST be an array `[]`.
    - `order.customerId` MUST be a valid string (or null temporarily, but fixed by maintenance).
2.  **Deduplication**:
    - Do not create duplicate Reservations for the same `orderId` + `productId`.
    - Do not create duplicate Customers (match by normalized phone).
3.  **Normalization**:
    - Always run `normalizeOrder` before returning API responses to "heal" old data.

## 7. Deployment Flow
1.  **Development**: AI Studio / Local Environment.
2.  **Build**: `npm run build` (Client build -> `dist/`).
3.  **Commit**: Push to GitHub repository.
4.  **Deploy**: Render automatically builds and starts `server.ts`.

## 8. Maintenance Endpoints
Protected by `x-admin-token`.

-   `POST /api/maintenance/rebuild-orders`:
    -   Normalizes all orders.
    -   Ensures customers exist for all orders.
    -   Creates missing reservations.
    -   Saves fixed data.
-   `POST /api/maintenance/fix-customer-links`:
    -   Repairs broken `customerId` links by searching phone/email.

## 9. Principles of Changes
1.  **UI Stability**: Do NOT rewrite React components unless explicitly requested. Visual regression is high risk.
2.  **Server-Side Logic**: Implement business logic in `server.ts` to ensure consistency across API/Webhooks.
3.  **WooCommerce Safety**: Never break the sync logic. It is the source of truth for sales.
4.  **Data Safety**: Always read-modify-write. Use `normalizeOrder` to prevent crashes.

---

## How to onboard new AI assistant into this project

**Context to provide:**
1.  **Source Code Archive**: Full content of the repository.
2.  **This README.md**: Essential for understanding the hidden business logic and stability constraints.

**Key Instructions for AI:**
-   **Read `server.ts` first**: It contains the core logic for Sync, Normalization, and Data Integrity.
-   **Respect `normalizeOrder`**: Use it when modifying or creating orders.
-   **Do not assume data quality**: Old data might be partial. Always check for existence of arrays/objects.
-   **UI is sacred**: Only touch `src/` if asked to change the interface. Fix logic in `server.ts`.

## Technical Summary
- **Stack**: Node.js (Express) + React/Vite + JSON storage (data/*.json)
- **Order**: Central entity. MUST have `items[]` (never undefined), `customerId`, `reservationIds[]`.
- **Customer Stats**: `ordersCount`, `totalSpent`, `lastOrderAt` are calculated from `orders`, not stored in `customers.json`.
- **Data Loading**: UI pages (`Customers`, `CustomerDetail`) read data from API (`/api/customers`, `/api/customers/:id`), not from in-memory store.
- **Stability Rule**: `appStore` getters never return `undefined` (arrays -> `[]`), `statusConfigs` has fallback.

## Change Log
- **Fix**: Resolved crash in `OrderDetail` caused by `products.find` on undefined array. Added `(products ?? []).find(...)` guard.
- **Fix**: Hardened `appStore` getters (`getProducts`, `getOrders`, etc.) to always return arrays `[]` instead of `undefined`.
- **Fix**: Ensured `state.products` is always initialized as an array, even if `localStorage` data is malformed.
- **Fix**: Woo products pagination (page 2+ now loads). Removed incorrect `effectiveMaxPages` logic that limited products to 1 page.
- **UI**: Improved System Logs contrast for readability (dark background, specific colors).
- **Feat**: Implemented robust Nova Poshta data extraction (city, warehouse, delivery type) from WooCommerce orders.
- **Feat**: Added PATCH endpoints for order updates (status, logistics, customer) to improve data integrity.
- **Fix**: Improved order date accuracy (using Woo creation date) and sorting in Orders list.
- **Feat**: Enhanced Order Detail view to show product images and variation SKUs.
- **Fix**: Improved customer LTV calculation and linking logic (fallback to phone/email).

## 10. Woo Sync / NP Delivery / TTN

### Data Model (`order.delivery`)
Stores normalized logistics data:
- `cityRef`, `cityName`: Nova Poshta City
- `warehouseRef`, `warehouseName`: Nova Poshta Warehouse
- `deliveryType`: 'branch' | 'postomat' | 'courier'
- `ttnNumber`, `ttnRef`: Created TTN details
- `ttnData`: Full response from NP API

### API Endpoints
- `PATCH /api/orders/:id/status`: Update status (triggers history & stock logic).
- `PATCH /api/orders/:id/logistics`: Update delivery details (city, warehouse).
- `PATCH /api/orders/:id/customer`: Update customer info.
- `POST /api/np/create-ttn`: Create InternetDocument on Nova Poshta.
  - Payload: `{ orderId, methodProperties }`
  - Looks up order on server (by ID or WooID).
  - Updates `order.delivery` with TTN.

### Workflow
1.  **Import**: `POST /api/woo/sync/orders` fetches orders from WooCommerce.
2.  **Map**: `mapWooOrder` extracts NP data from `shipping_lines` or `meta_data`.
3.  **UI**: `OrderDetail` allows selecting Warehouse (local filter).
4.  **TTN**: Clicking "Create TTN" calls `appStore.createNPOrder` -> `/api/np/create-ttn`.

### Testing
1.  Sync an order from Woo.
2.  Open Order Detail.
3.  Ensure City/Warehouse are populated (or select manually).
4.  Click "Create TTN".
5.  Check "Доставка" block for TTN number.

## 11. Nova Poshta Updates (Feb 2026)

### Cache Refresh
- **Endpoint**: `POST /api/np/cache/warehouses/refresh`
- **Function**: Clears `cache_store` entries for `warehouses:%`, `cities:%`, and `streets:%`.
- **Usage**: Button in Settings -> NP Settings.

### Warehouse Search
- **API**: `/api/np/cities` and `/api/np/warehouses`.
- **Search**: Supports searching for both branches and postomats.
- **Auto-resolve**: Automatically attempts to resolve `npWarehouseRef` from `npWarehouseName` (from Woo) when opening an order. It matches the city and looks for the warehouse number in the string.
- **Delivery Type**: Correctly handles 'branch' vs 'postomat' filtering based on order data or name heuristic.

### Testing Flow
1.  Open an Order.
2.  In the "Delivery" block, click "Edit".
3.  Select a City (search works via API).
4.  Select a Warehouse (search works via API).
5.  Save.
6.  Click "Create TTN".

## 13. Monobank Integration (Feb 2026)

### Features
- **Account Selection**: Users can select a specific FOP account (UAH) from a dropdown in Settings.
- **Token Validation**: Validates the API token before saving and using it.
- **Sync**: Imports statements for a specified period (default 31 days) into `bank_transactions`.
- **Rate Limiting**: Handles `429 Too Many Requests` gracefully, respecting the `retryAfter` header.
- **Logging**: Detailed system logs for sync start, progress, errors, and rate limits.
- **Payments Page**: Displays imported FOP transactions with filtering and linking capabilities.
- **Storage**: Transactions are stored server-side in the `bank_transactions` key of `kv_store`.

### Configuration Flow
1.  **Settings Page**:
    -   Enter Monobank API Token (from https://api.monobank.ua/).
    -   Click "Зберегти" (Save Token).
    -   Click "Завантажити" (Load Accounts) to fetch available accounts (`/api/mono/accounts`).
    -   Select the desired UAH account from the dropdown.
    -   Click "Зберегти" (Save Account).
2.  **Sync**:
    -   Click "Синхронізувати виписку" (`/api/mono/sync`) to manually trigger a sync.
    -   Transactions will appear in the "Платежі (FOP)" section.

### API Endpoints
-   `GET /api/mono/accounts`: Fetches accounts using the saved token.
-   `POST /api/secrets/monoAccountId`: Saves the selected account ID.
-   `POST /api/mono/sync`: Syncs statements. Accepts `{ days, accountId }`.
-   `GET /api/bank-transactions`: Retrieves all stored transactions.

### Monobank Integration
The system integrates with Monobank Personal API to fetch FOP account statements.

**Endpoints:**
-   `GET /api/mono/accounts`: Fetches list of accounts. Requires `X-Token` (Monobank) and `x-admin-token` (System).
-   `POST /api/mono/sync`: Syncs statements for a selected account. Body: `{ days: 31, accountId: "..." }`.
-   `GET /api/mono/transactions`: Retrieves stored transactions.

**Error Handling:**
-   **401 Unauthorized**:
    -   "Unauthorized (missing/invalid ADMIN_TOKEN)": The request header `x-admin-token` is missing or incorrect.
    -   "Invalid Monobank token": The Monobank API key stored in secrets is invalid or expired.
-   **429 Too Many Requests**:
    -   "Too many requests": Monobank API rate limit hit (60s). The response includes `retryAfterSeconds`.
-   **400 Bad Request**:
    -   "Monobank token not configured": Token is missing in secrets.
    -   "Account ID not selected": Sync attempted without a selected account.

**Configuration:**
1.  Go to Settings -> Monobank.
2.  Enter your Monobank API Token (from https://api.monobank.ua/).
3.  Click "Save".
4.  Click "Load Accounts" (this calls `/api/mono/accounts`).
5.  Select your FOP account (UAH).
6.  Click "Save Account".
7.  Click "Sync Statement" to test.

**Storage:**
-   `mono_token` (secret): Monobank API Token.
-   `mono_account_id` (secret): Selected Account ID.
-   `bank_transactions` (file): Stored transactions.

## 15. Nova Poshta Auto-Resolution & Workflow (Feb 2026)

### Overview
The system now automatically resolves Nova Poshta City and Warehouse references (Refs) from text fields provided by WooCommerce. This ensures that orders imported with just "Kyiv" and "Branch 1" are correctly linked to the official NP database, allowing for immediate TTN creation.

### Workflow
1.  **Robust Extraction**:
    -   `mapWooOrder` and `mergeWooOrder` extract NP data from meta fields (e.g., `wcus_city_ref`) or fallback to address fields (`shipping.city`, `shipping.address_1`).
    -   If meta is missing, it parses the address for warehouse numbers (e.g., "Відділення №31" -> "31").

2.  **Server-Side Resolution (`resolveNPRefsForOrder`)**:
    -   **City**: Searches NP API by name. If found, sets `npCityRef` and normalizes `npCityName`.
    -   **Warehouse**: Searches NP API by number or description within the resolved City.
    -   **Matching Logic**:
        -   Extracts digits from the warehouse name to match by `Number`.
        -   Prioritizes "Postomat" if the query contains "поштомат".
        -   Updates `deliveryType` automatically if a postomat is resolved.
    -   **Persistence**: Resolved Refs are saved to `order.delivery` and top-level `npCityRef`/`npWarehouseRef` fields.

3.  **Customer Sync**:
    -   `ensureCustomerExists` automatically updates the linked Customer's NP fields (`npCityRef`, `npWarehouseRef`, etc.) from the latest imported order.
    -   The customer's display `city` is also updated to match the resolved NP city name.

4.  **Customer Detail Editing**:
    -   The Customer Detail page now uses autocomplete dropdowns for City and Warehouse, mirroring the Order Detail UX.
    -   City search triggers on focus/input (min 2 chars).
    -   Warehouse search is enabled after city selection and filters by city.

### Testing Procedures
1.  **Order Import (Webhook/Sync)**:
    -   Create a WooCommerce order with "Kyiv" in the city field and "31" in the address field.
    -   Sync the order or wait for the webhook.
    -   Open the Order in CRM. The "Delivery" block should show "Київ" and "Відділення №31" with their respective Refs.
    -   Verify that "Create TTN" is enabled immediately.

2.  **Customer Auto-Update**:
    -   Import an order for an existing customer with new delivery details.
    -   Navigate to the Customer's profile.
    -   Verify that the City and Warehouse fields reflect the details from the latest order.

3.  **Manual Customer Editing**:
    -   Go to a Customer page. Click "Edit".
    -   Clear the City field and type "Львів". Select "Львів" from the dropdown.
    -   Click the Warehouse field. Type "10". Select "Відділення №10" from the dropdown.
    -   Save and verify that the data persists after page reload.
## 16. Customer Nova Poshta Dropdown Implementation (Feb 2026)

### Overview
The Customer Detail page now features interactive autocomplete dropdowns for City and Warehouse fields, providing a consistent experience with the Order Delivery block.

### Implementation Details
-   **City Dropdown**:
    -   Uses `/api/np/cities` for autocomplete.
    -   Triggers search on focus if the input contains at least 2 characters.
    -   Selecting a city automatically clears the previously selected warehouse to prevent data inconsistency.
-   **Warehouse Dropdown**:
    -   Enabled only after a city is selected (`npCityRef` is present).
    -   Uses `/api/np/warehouses` filtered by the selected city.
    -   Shows all warehouses for the city on focus (even if the search field is empty).
    -   Supports searching by warehouse number (e.g., "31") or address text.
-   **Data Storage**:
    -   The `PATCH /api/customers/:id` endpoint stores the following fields:
        -   `npCityRef`: Nova Poshta internal city reference.
        -   `npCityName`: Normalized city name.
        -   `npWarehouseRef`: Nova Poshta internal warehouse reference.
        -   `npWarehouseName`: Full description of the warehouse.
-   **Order Sync**:
    -   When a new order is imported from WooCommerce, the customer's Nova Poshta data is automatically updated from the order's delivery details. This ensures the customer profile always has the most recent shipping information.

The system logs critical events to the `logs_store` table. Examples:

-   **NP Cache Refresh**:
    ```
    [INFO] Cleared NP warehouse cache: 150 entries deleted
    ```
-   **Monobank Sync**:
    ```
    [INFO] Mono Sync Start: Account=... Days=31
    [INFO] Mono Sync: Imported 5, Updated 0, Total 5
    [ERROR] Mono Sync Exception: 429 Too Many Requests (Retry after 60s)
    ```
-   **Woo Sync**:
    ```
    [INFO] Woo Order Sync: Imported 10, Updated 2
    ```

### Storage Architecture
-   **`cache_store`**: Stores cached Nova Poshta responses (cities, warehouses) to minimize API calls and improve UI speed.
-   **`bank_transactions`**: Stores Monobank FOP statements. Key in `kv_store`.
-   **`secrets_store`**: Securely stores sensitive keys:
    -   `mono_token`: Monobank API Token.
    -   `mono_account_id`: Selected FOP Account ID.
    -   `np_api_key`: Nova Poshta API Key.

## Changelog (Recent Updates)
-   **NP Delivery**: Fixed cache clearing logic (now targets `cache_store`), improved warehouse search and auto-resolve logic.
-   **Monobank**: Added account selection, token validation, rate limit handling, and detailed logging.
-   **Logging**: Improved system logging for better debugging and transparency.
-   **UI**: Updated Settings page for better UX with Monobank and NP configuration.
-   **Monobank Fix (Feb 2026)**:
    -   Fixed `GET /api/mono/accounts` response shape to return `{ accounts: [...] }` instead of a raw array, resolving the "Unknown error" in UI.
    -   Fixed `logs_store` persistence in `log()` function to use the correct `ts` column instead of `created_at`.
    -   Added detailed logging for Monobank account requests and API errors.

## Feb 2026 Stability Fixes & Root Causes

### 1) Monobank "Unknown error"
**Root cause:**
- `/api/mono/accounts` returned a raw array instead of a structured `{ accounts: [] }` object, which the frontend expected.
- `logs_store` used the wrong column name (`created_at` instead of `ts`) in the SQL insert statement, causing database logging to fail silently.

**Fix:**
- Standardized the response shape for all Monobank API endpoints.
- Fixed the `log()` function to use the correct `ts` column for timestamps.
- Added structured logging for account fetching and API errors.
- Improved error propagation from the backend to the UI.

### 2) Nova Poshta auto-resolution not filling warehouse
**Root cause:**
- Nova Poshta internal references (Refs) were not resolved during the initial order import from WooCommerce.
- The system relied on manual UI searches to populate Refs, which was inefficient.
- WooCommerce meta fields for shipping were inconsistent across different orders.

**Fix:**
- Implemented a robust server-side `resolveNPRefsForOrder()` function.
- Configured this function to run automatically during WooCommerce sync and webhook processing.
- Added a manual `/api/orders/:id/resolve-np` maintenance endpoint.
- Improved warehouse number matching logic, including better detection of branches vs. postomats.

### 3) TTN creation blocked by stock control
**Root cause:**
- The TTN creation endpoint incorrectly reused the reservation-based stock validation logic.
- This blocked shipment creation for orders where stock was technically "insufficient" due to overlapping reservations, even when physical items were available for shipping.

**Fix:**
- Removed the restrictive stock validation from the TTN creation flow.
- Maintained stock control logic exclusively for the reservation system to ensure inventory accuracy without blocking logistics operations.

## 17. NP Label Printing Fix (Feb 2026)

### Problem
After creating a TTN, clicking the "Print" button resulted in a "Failed to fetch label from server" error. This was caused by an unreliable implementation of the label retrieval endpoint which attempted to use a non-standard JSON API method and lacked proper error handling.

### Solution
-   **Server-Side (`/api/np/label`)**:
    -   Switched to the official Nova Poshta printing URL pattern: `https://my.novaposhta.ua/orders/printMarking100x100/orders/{REF}/type/pdf/apiKey/{KEY}`.
    -   Implemented internal lookups to find the correct `ttnRef` (UUID) from the tracking number if not directly provided.
    -   Configured the endpoint to return a raw PDF stream with correct headers (`Content-Type: application/pdf`, `Content-Disposition: inline`).
    -   Added detailed logging for request parameters, NP response status, and byte counts.
-   **Frontend (`OrderDetail.tsx`)**:
    -   Improved error handling to distinguish between PDF streams and JSON error responses.
    -   Uses `response.blob()` to handle the binary data and `URL.createObjectURL` to open the label in a new tab.
    -   Added user alerts for specific error messages returned by the server.

### How to Test
1.  Open an order that has a tracking number (TTN).
2.  Click the **"Друк"** (Print) button in the logistics block.
3.  A new browser tab should open displaying the 100x100 PDF marking for the shipment.
4.  Check **System Logs** in Settings to verify the "SUCCESS" log with the PDF byte size.

## 18. Payments Linking Rules (Feb 2026)

### One-to-One Rule
Each bank transaction can be linked to exactly one order. This prevents double-accounting and ensures clear payment tracking.

### Behavior
-   **Payments Page**:
    -   Shows linking status for each transaction.
    -   If linked, displays the Order ID and provides an "Unlink" button.
    -   If unlinked, provides a "Link" button to manually attach it to an order.
    -   Linking is disabled if the transaction is already attached to another order.
-   **Order Detail**:
    -   The "Attach Payment" modal only shows payments that are either unlinked or already linked to the current order.
    -   Unlinking a payment removes the reference from both the transaction and the order.
-   **Backend Enforcement**:
    -   `POST /api/payments/link` rejects requests if the payment is already linked to a different order (409 Conflict).
    -   Both `bank_transactions` and `orders` data stores are updated atomically to maintain consistency.

### Endpoints
-   `POST /api/payments/link`: Body `{ transactionId, orderId, note? }`
-   `POST /api/payments/unlink`: Body `{ transactionId }`

## 21. Monobank Acquiring (Plata by Mono) — webhook payments & auto paid

### Overview
The CRM supports ingesting payment events from Monobank Acquiring (Plata by Mono) via webhooks. When a successful payment is received, the system can automatically link it to an existing order and mark the order as paid.

### Configuration
1. **Acquiring Token**: In the CRM Settings -> Monobank section, enter your Monobank Acquiring Token (Merchant Token). This token is used to fetch the public key required for webhook signature verification.
2. **Auto-mark Paid**: Ensure the "Автоматично відмічати замовлення як оплачені" toggle is enabled in the settings.
3. **Webhook URL**: Configure your Monobank Acquiring webhook URL to point to: `https://<your-crm-url>/api/webhooks/mono/acquiring`

### Auto-Matching Logic
When a webhook is received, the system attempts to match the payment to an order using the `reference` field from the webhook payload. The matching priority is:
1. Exact match with the CRM internal order `number` (string comparison).
2. Exact match with the `wooId` (WooCommerce Order ID).
3. Fallback: Exact match on the `amount` AND the order creation time is within +/- 2 hours of the webhook modification time.

### Security
- Webhook signatures are verified using RSA-SHA256 against Monobank's public key.
- The public key is fetched dynamically using your Acquiring Token and cached for 24 hours.
- The `/api/webhooks/mono/acquiring` endpoint strictly requires the `x-sign` header and processes the raw request body to ensure accurate signature verification.

### Testing
- **Invalid Signature**: Send a POST request to `/api/webhooks/mono/acquiring` with an invalid or missing `x-sign` header. The server will respond with `401 Unauthorized`.
- **Valid Webhook**: A valid webhook will be stored in the `mono_acquiring_events` table.
- **Auto-Linking**: If the webhook reference matches an order, a new Bank Transaction will be created and linked to the order, and the order's payment status will be updated to `paid`.
- **Idempotency**: The system prevents double-processing of the same event state and prevents linking the same acquiring payment to multiple orders.

### Signature Verification
The system uses HMAC-SHA256 to verify the authenticity of incoming webhooks from WooCommerce.

**Important Implementation Note:**
-   **`rawBody` Requirement**: For signature verification to work, the application must capture the raw request buffer. This is handled in `server.ts` by using `express.raw({ type: 'application/json' })` specifically for the `/api/webhooks/woocommerce` routes. This ensures the exact bytes sent by WooCommerce are used for the HMAC calculation, preventing signature mismatches caused by JSON parsing and stringification.
-   **Security**: Verification uses `crypto.timingSafeEqual` to prevent timing attacks.
-   **Debugging**: Detailed logs are available in the CRM (Settings -> System Logs) showing the webhook topic, event, signature presence, body length, and validation result (including signature prefixes).

### Troubleshooting 401 Errors
If WooCommerce reports a "401 Unauthorized" error for webhooks:
1.  Verify that the **Webhook Secret** in WooCommerce settings matches the one entered in the CRM (Settings -> WooCommerce).
2.  Check the **System Logs** in the CRM. Look for "WooCommerce webhook debug" entries.
3.  Ensure the server is capturing `rawBody`. If "rawBody missing" appears in logs, the body parser configuration is likely incorrect.

### Testing Webhooks
To test the integration and reproduce issues:
1. **Using webhook.site**:
   - Go to [webhook.site](https://webhook.site) and copy your unique URL.
   - In WooCommerce -> Settings -> Advanced -> Webhooks, create a new webhook pointing to the webhook.site URL.
   - Set a Secret (e.g., `mysecret123`).
   - Trigger an event (e.g., update an order).
   - Inspect the request on webhook.site. You will see the `x-wc-webhook-signature` header and the raw JSON body.
   - You can use this raw JSON and the secret to verify the HMAC-SHA256 calculation manually.
2. **Checking CRM Logs**:
   - Go to the CRM -> Settings -> System Logs.
   - Look for entries starting with `WooCommerce webhook debug:`.
   - These logs show the topic, event, resource, delivery ID, whether a signature was present, the raw body length, and the first 10 characters of both the received and expected signatures.
   - If the signatures don't match, ensure the Secret in WooCommerce exactly matches the one in the CRM settings.

## 19. Payments UX (Feb 2026)

### UI Enhancements
-   **Order Attach Modal**: The header now explicitly shows the customer's name (e.g., "Прив’язати платіж — Ореста Сенів") to help managers verify the payment belongs to the correct person.
-   **Amount Formatting**:
    -   Income (positive amounts) are displayed in **emerald green** with a `+` sign.
    -   Expenses (negative amounts) are displayed in **red** with a `-` sign.
    -   Consistent formatting across the FOP Payments list, Order Detail payment list, and the new Payment Details modal.
-   **Payment Details Modal**:
    -   Clicking any row in the FOP Payments table opens a detailed view.
    -   Displays: ID, Date/Time, Amount, Payer, Description, Counterparty (Name/IBAN), and Account.
    -   Includes a "Технічні дані" (RAW) section for debugging.
    -   Allows linking/unlinking directly from the modal.
-   **Improved Actions**:
    -   Replaced small icon-only buttons with larger, labeled "Прив’язати" and "Відв’язати" buttons in the Payments table for better accessibility.
-   **One-to-One Rule**: Reinforced the rule that one payment can only be linked to one order. Linked payments are filtered out from the "Attach Payment" modal in other orders.

## 21. WooCommerce Sync (Simplified)

The WooCommerce sync interface has been simplified to a two-column layout (Orders and Products) with predefined server-side logic for pagination and throttling.

### Sync Actions
1. **Оновити всі замовлення**: Fetches all orders from WooCommerce (up to 100 pages, 100 items per page).
2. **Завантажити нові замовлення**: Fetches only orders created/modified after the last successful sync date.
3. **Завантажити замовлення з дати**: Fetches orders after a specific date selected via a date picker.
4. **Оновити всі товари**: Fetches all products from WooCommerce.
5. **Завантажити нові товари**: Fetches only products updated after the last successful sync date.

### Server-Side Logic
All sync operations now use hardcoded safe settings on the server:
- **Pagination**: 100 items per page (`perPage=100`).
- **Throttling**: 700ms delay between page requests (`delayMs=700`).
- **Safety Limits**: Maximum of 100 pages per sync operation.
- **State Tracking**: The server stores `lastOrdersSyncAt` and `lastProductsSyncAt` in the secrets store to enable incremental "new" syncs.


## 22. Plata by Mono – Advanced Integration (Feb 2026)

### Invoice Caption Configuration
- **Feature**: Customizable invoice description for Monobank Acquiring.
- **Setting**: In Settings -> Monobank -> Plata by Mono, use the "Invoice caption" field.
- **Template**: Supports `{{orderNumber}}` placeholder.
- **Default**: "Замовлення #{{orderNumber}} — THE OTHERS".
- **Behavior**: This caption is sent as the `description` field when creating an invoice.

### Webhook Integration
- **Endpoint**: `POST /api/plata/webhook` (aliased to `/api/webhooks/mono/acquiring`).
- **Security**: Verifies `X-Sign` header using Monobank's public key (ECDSA).
- **Processing**:
  1. Validates signature.
  2. Parses payload (`invoiceId`, `status`, `amount`, `reference`, `modifiedDate`).
  3. Checks for existing processed events (Idempotency).
  4. Matches payment to Order.
  5. Creates `BankTransaction`.
  6. Links transaction to Order.
  7. Marks Order as 'Paid' (if enabled in Settings).

### Auto-Matching Logic
The system matches incoming webhooks to orders using the following priority:
1. **Reference**: Exact match of `reference` field to `order.number` or `order.wooId`.
2. **Fallback**: If reference match fails, searches for an order with:
   - Exact `amount` match.
   - Created within +/- 2 hours of the webhook event.

### Idempotency Protection
- **Mechanism**: Stores processed event IDs (`invoiceId` + `status`) in `mono_acquiring_events` table.
- **Behavior**: Duplicate webhooks for the same event are ignored to prevent double payments or status overwrites.

### Render Fallback Polling
- **Problem**: Free Render instances may spin down, causing missed webhooks.
- **Solution**: A polling job runs every 5 minutes (and on server start).
- **Logic**:
  1. Fetches the last 20 invoices from Monobank API.
  2. Filters for 'success' status.
  3. Processes them through the same logic as webhooks (matching, linking, paying).
  4. Ensures no duplicates via the Idempotency check.

## 23. Nova Poshta – Additional Info (Feb 2026)
- **Feature**: Configurable "Additional Information" field for TTN creation.
- **Options**:
  - `None`: Field left empty.
  - `SKU + Size`: Sends "SKU [Size]" (e.g., "BOOT-BLK-38 [38]").
  - `Name + Size`: Sends "Product Name [Size]".
- **Configuration**: Settings -> Nova Poshta -> Defaults.

## 24. Order UI Improvements (Feb 2026)
- **Header**: Redesigned for better readability. Includes Order #, Status, Creation Date, and editable Shipment Date.
- **Products Table**: Added 50x50px thumbnail column with placeholder for missing images.
- **Production**: Fixed a bug where bulk status updates failed (`bulkSetProductionStatus`).

## 25. Test Checklist
- [ ] **Monobank Invoice**: Create invoice, verify caption matches settings.
- [ ] **Monobank Webhook**: Simulate webhook with valid/invalid signature. Verify order status update.
- [ ] **Monobank Polling**: Wait 5 mins, verify recent invoices are processed.
- [ ] **Nova Poshta**: Create TTN with "SKU + Size" option. Verify `AdditionalInformation` in NP response/document.
- [ ] **Order UI**: Check header layout and product thumbnails.
- [ ] **Production**: Select multiple production orders and change status.
