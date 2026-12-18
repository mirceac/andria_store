# E-commerce Platform

A modern, feature-rich e-commerce platform built with React and Express.js, delivering seamless and interactive online shopping experiences with robust backend infrastructure and comprehensive user engagement features.

## Features

- 🛍️ Product browsing with search and sorting
- 🌗 Light and dark themes, selectable in Display settings
- 🛒 Shopping cart management
- 👤 User authentication
- 💳 Secure payments with Stripe
- 📦 Order tracking
- 🔐 Admin dashboard
  - Product management
  - Order management
  - Customer overview

## Tech Stack

- **Frontend**: React with TypeScript
- **Backend**: Express.js
- **Database**: PostgreSQL with Drizzle ORM
- **State Management**: Zustand
- **Authentication**: Passport.js
- **Payment Processing**: Stripe
- **Styling**: Tailwind CSS + shadcn/ui
- **Routing**: Wouter
- **API Calls**: TanStack Query

## Prerequisites

- Node.js (v18 or higher)
- PostgreSQL
- Stripe account for payment processing

## Environment Variables

Create a `.env` file in the root directory with the following variables:

```env
# Example environment variables
DATABASE_URL=postgresql://user:password@localhost:5432/your_database
STRIPE_SECRET_KEY=your_stripe_secret_key
```

### Firebase image and PDF export

To export an image or PDF from the local-folder gallery, enter the Firebase web app's
API key, auth domain, project ID, storage bucket, and app ID in the export
dialog. Find these in Firebase Console under Project settings > Your apps.
The supplied project's bucket is `andria-68fd6.firebasestorage.app`. These are
public client settings; never enter a service-account key or password. The
optional “Remember configuration” setting stores them in this browser for the
current app account; it does not save the Google login.

Enable the Google sign-in provider in Firebase Authentication and add the app's
domain to Firebase Authentication's authorized domains. Configure Firebase
Storage security rules (version 2) to allow the intended Firebase users to list and upload
in the desired paths. Google sign-in or a Firebase console role alone does not
grant the web client access; do not make the entire bucket public for this.
Use HTTPS or localhost for the browser sign-in.

Automatic folder discovery requires `list` permission at the bucket root.
For example, add the following inside `match /b/{bucket}/o` in version 2
Storage rules, replacing the placeholder with the Firebase Authentication UID
of an authorized user:

```
match /{allPaths=**} {
  allow list: if request.auth != null && request.auth.uid == "FIREBASE_AUTH_UID";
}
```

This permits that user to list names throughout the bucket, but does not grant
file download or upload permissions. Configure those separately for the intended
paths. A `storage/unauthorized` error means access was denied, not that no folder
exists.

Sign in to the app and select **Local folder** in the gallery's display settings.
Choose a local folder or photos, then use the export button next to **View**
on an image or PDF. Enter the web configuration and sign in through the Google popup
with an authorized account. If the bucket has exactly one top-level folder,
the app opens it automatically; otherwise, browse or enter a bucket folder.
Enter a product name and select a gallery category. The app uploads the
file using the entered product name as the Firebase filename and creates a
private product with that name, price zero, and the Firebase download URL.
The name cannot contain slashes. Image names cannot end in a PDF or video extension;
PDF filenames automatically receive a `.pdf` extension when needed. Uploading
replaces an existing file with the same name in the selected folder.
Firebase download URLs are bearer links: anyone with the URL can view the
file, even when the gallery item is private. The Firebase session is held in
memory for the export dialog and signed out when it closes.
PDF viewing in the gallery may also require the bucket's CORS configuration to
allow browser GET requests from the app's origin.

If the upload or database save reports an error, check the displayed Firebase
path and gallery before retrying. An interrupted request may have completed,
and Firebase objects are not automatically deleted on failure.

## Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Set up the database:
   ```bash
   npm run db:push
   ```
4. Create an admin user:
   ```bash
   curl -X POST http://localhost:5000/api/create-admin
   ```

## Development

Run the development server:

```bash
npm run dev
```

This will start:
- Frontend development server
- Backend API server
- Database connection

The application will be available at `http://localhost:5000`

## Production

To run the application in production mode:

1. Build the frontend:
   ```bash
   npm run build
   ```

## Admin Access

Default admin credentials:
- Username: `admin`
- Password: `admin`

## Available Routes

### Public Routes
- `/` - Home page with product listing
- `/auth` - Login/Register page
- `/product/:id` - Individual product page

### Protected Routes (Requires Authentication)
- `/cart` - Shopping cart
- `/orders` - Order history
- `/checkout/success` - Payment success page

### Admin Routes (Requires Admin Access)
- `/admin/products` - Product management
- `/admin/orders` - Order management

## API Endpoints

### Authentication
- `POST /api/register` - Register new user
- `POST /api/login` - User login
- `POST /api/logout` - User logout
- `GET /api/user` - Get current user

### Products
- `GET /api/products` - List all products
- `GET /api/products/:id` - Get single product
- `POST /api/products` - Create product (Admin only)
- `PATCH /api/products/:id` - Update product (Admin only)

### Orders
- `POST /api/orders` - Create order
- `GET /api/orders` - Get user orders
- `GET /api/admin/orders` - Get all orders (Admin only)
- `PATCH /api/admin/orders/:id` - Update order status (Admin only)

### Payment
- `POST /api/create-checkout-session` - Create Stripe checkout session

## Features Overview

### Product Management
- Add new products with name, description, price, and stock
- Upload product images
- Edit existing products
- Track inventory

### Local folder gallery
- Signed-in users can switch between the store gallery and **Local folder** on the home page.
- Choose a folder to browse its subfolders as categories and its images, PDFs, and supported videos as gallery items. Files stay on the device; they are not uploaded or saved as products and cannot be viewed by other users.
- On phones or browsers without folder access, choose **photos or files** instead; the browser's picker determines whether a photo library or files are available. Individual selections have no folder hierarchy.
- Where the browser offers folder selection without the File System Access API, subfolders containing selected files appear as categories; empty folders cannot be detected.
- Choose **Refresh folder** to re-read changes when available. Otherwise, select the folder or files again to see changes. Access is temporary: after leaving the page or reloading, select them again.
- PDFs open in the same full-screen viewer as images, with zoom, rotation and page navigation.
- Folder picker availability varies by browser and device. The File System Access picker requires a secure context (HTTPS or localhost) and may ask for permission.

### Shopping Cart
- Add/remove products
- Update quantities
- Persistent cart (survives page refresh)
- Real-time total calculation

### User Authentication
- Secure registration and login
- Protected routes
- Session management
- Admin privileges

### Order Management
- Order history
- Order status tracking
- Admin order management
- Status updates

### Payment Processing
- Secure checkout with Stripe
- Order confirmation
- Success/failure handling

## Contributing

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Create a Pull Request

## License

MIT
