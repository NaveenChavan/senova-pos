# SENOVA POS

SENOVA POS is an offline-first desktop point of sale for cafés and restaurants.
Use it to take orders, run a kitchen display, collect payments, and print receipts
on the restaurant's own computer. The POS stores its data in a local SQLite database.

[Español](README.es.md) · [Português](README.pt.md) · [Français](README.fr.md) ·
[Türkçe](README.tr.md) · [Filipino](README.fil.md) · [Deutsch](README.de.md) ·
[简体中文](README.zh-CN.md) · [العربية](README.ar.md) · [اردو](README.ur.md)

![SENOVA POS showing a sample café menu and dine-in cart](docs/images/senova-pos.webp)

## Get SENOVA POS

Check [GitHub Releases](https://github.com/NaveenChavan/senova-pos/releases)
for installers published by SENOVA POS. See the
[Linux installation guide](docs/linux.md) for package and printer setup.
You can also [run from source](#development).

## Restaurant workflow

1. Set up your business, tax settings, menu, and tables in the desktop app.
2. Take orders at the counter, use the staff Server App, or enable
   [table QR ordering](docs/architecture/order-lifecycle.md#customer-table-qr-ordering).
3. View new items in the kitchen display and track preparation.
4. Open the table's check in the POS, collect payment, and print the receipt.

The POS, table QR page, kitchen display, and Server App can work on the local
network without internet access. Google Drive backup and WhatsApp require
separate setup.

## Development

Install Node.js 22 or later, then run:

```sh
git clone https://github.com/NaveenChavan/senova-pos.git
cd senova-pos
npm ci
npm ci --prefix frontend
npm run dev
```

The desktop app uses Electron and a Next.js static export. Express serves the
POS API on port 3001, the standalone kitchen display on port 3002, and the
staff Server App on port 3003 by default.

## Help and documentation

- [Documentation index](docs/README.md)
- [Printing setup](docs/printers.md)
- [Google Drive backup setup](docs/google-drive-setup.md)
- [Tax pack reference](docs/reference/tax-packs.md)
- [Contribution guide](CONTRIBUTING.md)
- [Report a problem](https://github.com/NaveenChavan/senova-pos/issues)

## License and acknowledgements

SENOVA Digital Labs maintains SENOVA POS, a fork of
[FloCafe](https://github.com/FreeOpenSourcePOS/FloCafe). The
[MIT license](LICENSE) includes the original copyright and the SENOVA POS notice.
