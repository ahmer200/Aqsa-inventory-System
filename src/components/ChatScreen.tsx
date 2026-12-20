import React, { useState } from 'react';
import { Paperclip, Send } from 'lucide-react';
import type { ABMSDatabase, ChatMessage, UserAccount } from '../types/abms';
import { formatPKTDateTime } from '../utils/dateUtils';

interface ChatScreenProps {
  db: ABMSDatabase;
  currentUser: UserAccount;
  onSendMessage: (msg: ChatMessage) => void;
}

export const ChatScreen: React.FC<ChatScreenProps> = ({
  db,
  currentUser,
  onSendMessage,
}) => {
  const [text, setText] = useState('');
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [attachType, setAttachType] = useState<ChatMessage['attachmentType']>('');
  const [attachLabel, setAttachLabel] = useState('');

  const canChat = currentUser.role === 'Owner' || currentUser.permissions.canChat;

  if (!canChat) {
    return (
      <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-6 text-sm text-slate-300">
        Chat permission is disabled for your account. Ask the Owner to enable &ldquo;Can Chat&rdquo;.
      </div>
    );
  }

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !attachLabel.trim()) return;
    onSendMessage({
      id: `chat_${Date.now()}`,
      senderName: currentUser.name,
      senderEmail: currentUser.email,
      text: text.trim() || `Shared ${attachType}: ${attachLabel}`,
      attachmentType: attachType || '',
      attachmentLabel: attachLabel.trim(),
      timestamp: formatPKTDateTime(),
    });
    setText('');
    setAttachType('');
    setAttachLabel('');
    setShowAttachMenu(false);
  };

  const selectAttachment = (
    type: NonNullable<ChatMessage['attachmentType']>,
    label: string,
  ) => {
    setAttachType(type);
    setAttachLabel(label);
    setShowAttachMenu(false);
  };

  return (
    <div className="rounded-xl border border-[#243B61] bg-[#13233F] p-5 flex flex-col h-[70vh] min-h-[420px]">
      <div className="border-b border-[#243B61] pb-3 mb-3">
        <h2 className="text-lg font-bold text-white">ABMS Group Chat</h2>
        <p className="text-xs text-slate-400">
          Team discussion for {db.settings.companyName} · Share invoices, QRs, PDFs, or notes.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pr-1">
        {db.chatMessages.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            No messages yet. Start the team conversation below.
          </p>
        ) : (
          db.chatMessages.map((m) => {
            const isSelf = m.senderEmail.toLowerCase() === currentUser.email.toLowerCase();
            return (
              <div
                key={m.id}
                className={`max-w-lg rounded-xl border p-3 ${
                  isSelf
                    ? 'ml-auto border-[#D4AF37]/50 bg-[#0A1628]'
                    : 'border-[#243B61] bg-[#0A1628]/70'
                }`}
              >
                <div className="flex items-center justify-between gap-4 text-[11px] text-slate-400">
                  <span className="font-semibold text-[#D4AF37]">{m.senderName}</span>
                  <span className="font-mono-num">{m.timestamp}</span>
                </div>
                <p className="mt-1 text-sm text-white whitespace-pre-wrap">{m.text}</p>
                {m.attachmentLabel && (
                  <p className="mt-2 rounded border border-[#243B61] bg-[#13233F] px-2.5 py-1 text-xs text-sky-300">
                    Attachment ({m.attachmentType?.toUpperCase()}): {m.attachmentLabel}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {attachLabel && (
        <div className="mt-2 flex items-center justify-between rounded-lg border border-[#D4AF37]/40 bg-[#0A1628] px-3 py-1.5 text-xs text-[#D4AF37]">
          <span>
            Attached {attachType?.toUpperCase()}: {attachLabel}
          </span>
          <button
            type="button"
            onClick={() => {
              setAttachType('');
              setAttachLabel('');
            }}
            className="text-slate-300 hover:text-white"
          >
            Remove
          </button>
        </div>
      )}

      {showAttachMenu && (
        <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5">
          <button
            type="button"
            onClick={() => selectAttachment('image', 'Gemstone_Photo.jpg')}
            className="rounded border border-[#243B61] px-2.5 py-2 text-xs text-slate-200 hover:border-[#D4AF37]"
          >
            Image
          </button>
          <button
            type="button"
            onClick={() => selectAttachment('pdf', 'Ledger_Document.pdf')}
            className="rounded border border-[#243B61] px-2.5 py-2 text-xs text-slate-200 hover:border-[#D4AF37]"
          >
            PDF
          </button>
          <button
            type="button"
            onClick={() =>
              selectAttachment(
                'invoice',
                db.sales[0]?.invoiceNo || 'NA-1215',
              )
            }
            className="rounded border border-[#243B61] px-2.5 py-2 text-xs text-slate-200 hover:border-[#D4AF37]"
          >
            Invoice
          </button>
          <button
            type="button"
            onClick={() =>
              selectAttachment('qr', db.inventory[0]?.sku || 'ABMS-001')
            }
            className="rounded border border-[#243B61] px-2.5 py-2 text-xs text-slate-200 hover:border-[#D4AF37]"
          >
            QR
          </button>
          <button
            type="button"
            onClick={() => selectAttachment('voice', 'Voice_Note_0:15')}
            className="rounded border border-[#243B61] px-2.5 py-2 text-xs text-slate-200 hover:border-[#D4AF37]"
          >
            Voice
          </button>
        </div>
      )}

      <form onSubmit={handleSend} className="mt-3 flex items-center gap-2">
        <button
          type="button"
          aria-label="Attach file or invoice"
          onClick={() => setShowAttachMenu((v) => !v)}
          className="rounded-lg border border-[#243B61] bg-[#0A1628] p-2.5 text-slate-300 hover:border-[#D4AF37] min-h-[44px] min-w-[44px] flex items-center justify-center"
        >
          <Paperclip className="w-4 h-4" />
        </button>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type message to ABMS Group..."
          className="flex-1 rounded-lg border border-[#243B61] bg-[#0A1628] px-3.5 py-2.5 text-sm text-white min-h-[44px]"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-xs font-bold text-[#0A1628] min-h-[44px]"
        >
          <Send className="w-4 h-4" />
          Send
        </button>
      </form>
    </div>
  );
};
