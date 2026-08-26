import RNFS from 'react-native-fs';
import Share from 'react-native-share';

const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface SpreadsheetFile {
  readonly filename: string;
  readonly base64: string;
}

async function writeSpreadsheet(file: SpreadsheetFile, directory: string): Promise<string> {
  const path = `${directory}/${file.filename}`;
  await RNFS.writeFile(path, file.base64, 'base64');
  return path;
}

export async function downloadSpreadsheet(file: SpreadsheetFile): Promise<string> {
  return writeSpreadsheet(file, RNFS.DownloadDirectoryPath);
}

export async function shareSpreadsheet(file: SpreadsheetFile): Promise<void> {
  const path = await writeSpreadsheet(file, RNFS.CachesDirectoryPath);
  await Share.open({
    url: `file://${path}`,
    type: XLSX_MIME_TYPE,
    filename: file.filename,
    failOnCancel: false,
  });
}
