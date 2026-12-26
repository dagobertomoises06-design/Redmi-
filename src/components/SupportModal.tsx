import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Heart, X } from 'lucide-react';
import QRCode from 'qrcode';

const SAO_RECIPIENT = 'Dagoberto S.Pontes';
const SAO_WALLET_DISPLAY = '776 094 218 3270';
const SAO_WALLET_RAW = '7760942183270';
const SAO_DEEP_LINK = `sao://send?to=${SAO_WALLET_RAW}`;

interface SupportModalProps {
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export function SupportModal({ onClose, onNotify }: SupportModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(SAO_DEEP_LINK, {
      width: 220,
      margin: 2,
      color: {
        dark: '#0e1014',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        // ignore QR generation failure
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleCopy = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(SAO_WALLET_RAW);
      ok = true;
    } catch {
      try {
        const el = document.createElement('textarea');
        el.value = SAO_WALLET_RAW;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        ok = document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      onNotify?.('Número da carteira Sao copiado!');
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-[#14171c] border border-white/14 rounded-sm overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-[#e59a2b] mb-0.5">
              <Heart className="w-3.5 h-3.5" />
              <span>Apoiar o Projeto</span>
            </div>
            <h2 className="font-display text-2xl font-bold text-white tracking-wide">
              Carteira Digital Sao
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 text-[#9ca3af] hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center text-center gap-4">
          <p className="text-xs text-[#b5bcc7] leading-relaxed">
            Gostou do jogo? Apoie o desenvolvimento enviando qualquer valor direto pela carteira digital <strong className="text-white">Sao</strong> em São Tomé e Príncipe.
          </p>

          <div className="bg-white p-2.5 rounded-sm shadow-md w-[204px] h-[204px] flex items-center justify-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Código QR para pagar na carteira Sao"
                className="w-full h-full block"
              />
            ) : (
              <div className="text-xs text-[#4b5563]">Gerando QR...</div>
            )}
          </div>

          <div className="w-full bg-[#1b1f26] border border-white/10 rounded-xs p-3 text-left space-y-2">
            <div>
              <div className="text-[10px] text-[#8d95a3]">Favorecido</div>
              <div className="text-sm font-semibold text-white">{SAO_RECIPIENT}</div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/8">
              <div>
                <div className="text-[10px] text-[#8d95a3]">Número da Carteira Sao</div>
                <div className="font-mono text-sm font-semibold text-[#e59a2b] tabular-nums tracking-wide">
                  {SAO_WALLET_DISPLAY}
                </div>
              </div>
              <button
                onClick={handleCopy}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/16 text-xs text-white rounded-xs transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#22c55e]" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copiar
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="w-full flex flex-col gap-2">
            <a
              href={SAO_DEEP_LINK}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#e59a2b] hover:bg-[#f0a73b] text-[#0e1014] text-xs font-semibold rounded-xs transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Abrir no App Sao
            </a>
            <div className="text-[10px] font-mono text-[#6b7280] break-all">
              {SAO_DEEP_LINK}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
