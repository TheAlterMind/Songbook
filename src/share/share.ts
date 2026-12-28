import { Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { errorText, notify } from '../utils/notify';

const isWeb = Platform.OS === 'web';

export type Shared = { name: string; text: () => string; html: () => string };

/** On the web expo-print prints the whole app, so the pages go into a hidden frame that prints itself. */
function printInFrame(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    document.getElementById('songbook-print')?.remove();
    const frame = document.createElement('iframe');
    frame.id = 'songbook-print';
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    frame.onload = () => {
      try {
        frame.contentWindow!.focus();
        frame.contentWindow!.print();
        resolve();
      } catch (e) {
        reject(e);
      }
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}

async function sharePdf({ name, html }: Shared): Promise<void> {
  // A4 at 72 points to the inch.
  const { uri } = await Print.printToFileAsync({ html: html(), width: 595, height: 842 });
  // The file is made with a random name; whoever gets it should see the song's.
  const safe = name.replace(/[\\/:*?"<>|%#\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Songbook';
  const named = `${FileSystem.cacheDirectory}${encodeURIComponent(safe)}.pdf`;
  await FileSystem.deleteAsync(named, { idempotent: true });
  await FileSystem.moveAsync({ from: uri, to: named });
  await Sharing.shareAsync(named, { mimeType: 'application/pdf', UTI: '.pdf', dialogTitle: name });
}

/** The ways to hand over a song or a collection, as menu entries. */
export function shareChoices(shared: Shared, showMessage: (message: string) => void): { label: string; run: () => void }[] {
  const safely = (title: string, run: () => Promise<unknown>) => () => {
    run().catch((e) => notify(title, errorText(e)));
  };
  if (isWeb) {
    return [
      { label: 'Print or save as PDF', run: safely('Could not print', () => printInFrame(shared.html())) },
      {
        label: 'Copy as text',
        run: safely('Could not copy', async () => {
          await Clipboard.setStringAsync(shared.text());
          showMessage('Copied as text');
        }),
      },
    ];
  }
  return [
    { label: 'Send as PDF', run: safely('Could not make the PDF', () => sharePdf(shared)) },
    { label: 'Send as text', run: safely('Could not share', () => Share.share({ message: shared.text(), title: shared.name })) },
    { label: 'Print', run: safely('Could not print', () => Print.printAsync({ html: shared.html(), width: 595, height: 842 })) },
  ];
}
