set -e
cd "$(dirname "$0")"
rm -rf out pdf; mkdir -p pdf
python3 build.py out
for f in ES EN; do
 soffice -env:UserInstallation=file:///tmp/lo-cvux --headless --convert-to 'pdf:writer_pdf_Export:{"UseTaggedPDF":{"type":"boolean","value":"true"},"DisplayPDFDocumentTitle":{"type":"boolean","value":"true"},"ExportBookmarks":{"type":"boolean","value":"true"}}' --outdir pdf out/CV_UX_Product_$f.docx >/dev/null 2>&1
 soffice -env:UserInstallation=file:///tmp/lo-cvux --headless --convert-to 'pdf:writer_pdf_Export:{"UseTaggedPDF":{"type":"boolean","value":"true"},"DisplayPDFDocumentTitle":{"type":"boolean","value":"true"}}' --outdir pdf out/CV_UX_Product_${f}_ATS.docx >/dev/null 2>&1
done
cd pdf; for f in ES EN; do pdftoppm -r 80 -png CV_UX_Product_$f.pdf $f; done; ls
