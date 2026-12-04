# Amar Arot — Project Overview

## What it is

Amar Arot (repository `pan-arat-hisab`, in-app name **Toka Hisab**) is a web-based accounting system for
**paan (betel leaf) wholesale arots** in Bangladesh. The whole user interface is in Bengali.

Arot staff use it to record daily sales (toka) while the market is running, then build the
daily ledger, supplier chalans and customer dues from those entries. One installation serves **many
arots**; each arot's data is kept separate.

## Purpose

- Replace paper toka books and manual ledgers with a shared, always-saved digital record.
- Let several staff enter sales at the same time on different phones/PCs, including while offline.
- Give the arot admin a live view of what staff are entering.
- Keep accounting data safe: no silent loss, no duplicates, and an audit trail and restore option for deletions.

## Main features

- Fast toka (sale entry) per kachi, with customer (paikar) lookup, quantity (bira) and rate.
- Automatic totals for kachi, daily ledger (kotiyan), chalan and customer dues.
- Printable views: kotiyan, chalan, customer statements, cash memos.
- Customer import from Excel/CSV/text, and legacy due/payment import.
- Data is saved in the browser first (IndexedDB), so it works offline, then synced to the server.
- Real-time updates between devices of the same arot.
- Role-based permissions per module and action (view, create, edit, delete, print, restore, manage).
- Audit log of financial changes; soft delete with a Restore screen.
- Local backups in the browser, plus automatic and manual server backups with restore.

## User roles

Defined in `src/types/auth.ts` (`AuthRole`):

| Role | Who | What they can do |
|---|---|---|
| `platform_super_admin` | Platform owner | Creates and manages arots, can enter an arot (optionally read-only "inspection mode"). |
| `arot_admin` | Arot owner / manager (**Admin**) | Full access to their own arot, manages users and permissions, sees all staff work, backups. |
| `moderator` | Senior staff | Wider default permissions than staff (customers, baki, cash entry); cannot manage admins or permissions. |
| `staff` | Sales staff (**Staff**) | By default: enter toka/kachi and chalan, view customers, kotiyan, dag somosti and their own dashboard. Sees only their own kachis unless the admin allows more. |

The admin can change each user's permissions using a module × action matrix (`#view-users`).

## Key modules

| Module | Bengali | Purpose |
|---|---|---|
| Dashboard | ড্যাশবোর্ড | Admin: live overview of all staff and kachis. Staff: personal summary. |
| Toka / Kachi | টোকা হিসাব / কাঁচি | Main sales entry. Each kachi (lot from a supplier) has rows: customer, bira, rate, total. |
| Customer | কাস্টমার | Customer (paikar) directory with codes, mobile, address; import from Excel/CSV. |
| Kotiyan | দৈনিক খতিয়ান | Daily ledger per customer; can post a customer's total to Baki (once only). |
| Chalan | চালান | Supplier sale statement for a kachi: commission, deductions (pani, hasil, bhara, …), final payable. |
| Dag Somosti | পানের দাগ সমষ্টি | Combined sales per customer for a date or date range. |
| Baki | বাকি হিসাব | Customer due ledger: dues, payments, balance, statements. |
| Cash | ক্যাশ খাতা | Cash receipts and expenses. |
| Users | ইউজার | Admin creates staff/moderators and sets permissions. |
| Restore | রিস্টোর ও ব্যাকআপ | Lists deleted rows, kachis, receipts, expenses, dues and payments for restore; local backup export/import. |

A separate **Super Admin** console manages arots across the platform.

## Technology stack

- **Next.js 16** (App Router, Turbopack), **React 19**, **TypeScript**
- **Tailwind CSS v4** (inline utility classes)
- **Node.js** server via Next.js API routes (route handlers)
- **MongoDB** (official `mongodb` driver v7), with a local JSON-file fallback when no database is configured
- Browser storage: **IndexedDB** (main local store) and LocalStorage (mirror)
- Real-time: **Server-Sent Events (SSE)**
- `xlsx` for Excel customer import

## Current status

**Implemented and tested locally:**
- All modules above work with the original UI and Bengali text.
- Multi-arot isolation, login, roles/permissions, offline entry and auto-sync, conflict merge, duplicate
  prevention, realtime updates, automatic server backups and restore.
- Tested against local JSON storage and a **local** MongoDB replica set, including two-browser sync tests
  and a load test with 100 arots and 1,000 staff.

**Pending (needs the client):**
- Production **MongoDB Atlas** credentials. The app has **not** been connected to or tested against the client's Atlas cluster.
- A **supported hosting plan and access**. Hostinger Premium Web Hosting does not run Node.js apps; Business, Cloud or VPS is needed.
- **Domain / DNS** configuration and SSL.
- **Live deployment** has not been done, and production testing has not been run.
- Migration of data from the client's real devices (the migration itself is automatic once deployed).

See [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) and [DEVELOPMENT_AND_DEPLOYMENT.md](DEVELOPMENT_AND_DEPLOYMENT.md) for details.
