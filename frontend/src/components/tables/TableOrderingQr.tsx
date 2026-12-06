'use client';

import { useState } from 'react';
import { QrCode } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

type OrderingLink = { url: string; qr_data_url: string };

export default function TableOrderingQr({
  tableId,
  tableName,
  canIssue,
}: {
  tableId: string;
  tableName: string;
  canIssue: boolean;
}) {
  const [link, setLink] = useState<OrderingLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDisable, setConfirmDisable] = useState(false);
  const path = `/tables/${encodeURIComponent(tableId)}/ordering-qr`;

  async function update(action?: 'enable' | 'disable') {
    setBusy(true);
    setError('');
    setConfirmDisable(false);
    try {
      if (action === 'enable') await api.post(path);
      if (action === 'disable') await api.delete(path);
      const { data } = await api.get<{ link: OrderingLink | null }>(path);
      setLink(data.link);
    } catch {
      setLink(null);
      setError('Could not load the ordering QR. Try opening this panel again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) void update();
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <QrCode size={12} /> Order QR
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Ordering QR · {tableName}</DialogTitle>
        <DialogDescription>
          Customers scan this code on the restaurant Wi-Fi to order at this table.
        </DialogDescription>
        {busy && (
          <p className="text-sm" role="status">
            Loading ordering QR…
          </p>
        )}
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        {!busy &&
          !error &&
          (link ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={link.qr_data_url}
                width={240}
                height={240}
                alt={`Ordering QR for table ${tableName}`}
                className="mx-auto max-w-full"
              />
              <p className="break-all text-sm text-muted-foreground" dir="ltr">
                {link.url}
              </p>
              {confirmDisable && (
                <p className="text-sm" role="status">
                  Disabling this link invalidates printed copies.
                </p>
              )}
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() =>
                    confirmDisable ? void update('disable') : setConfirmDisable(true)
                  }
                >
                  {confirmDisable ? 'Confirm disable' : 'Disable QR'}
                </Button>
                <Button asChild>
                  <a href={link.qr_data_url} download={`table-${tableName}-ordering-qr.png`}>
                    Download QR
                  </a>
                </Button>
              </DialogFooter>
            </>
          ) : (
            <DialogFooter>
              {canIssue ? (
                <Button onClick={() => void update('enable')}>Enable table ordering</Button>
              ) : (
                <p className="text-sm">
                  Ask a staff member with order creation access to enable this QR.
                </p>
              )}
            </DialogFooter>
          ))}
      </DialogContent>
    </Dialog>
  );
}
