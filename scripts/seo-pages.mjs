import ts from 'typescript';

const SITE_URL = 'https://sikanderart.com';

// Read the actual SEO props rather than maintaining a second metadata registry.
// Dynamic metadata must gain an explicit build-time implementation before use.
export function extractMetadata(source, filename) {
  const ast = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const entries = [];
  function visit(node) {
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText(ast) === 'SEO') {
      const entry = {};
      for (const attribute of node.attributes.properties) {
        if (!ts.isJsxAttribute(attribute) || !attribute.initializer || !ts.isStringLiteral(attribute.initializer)) {
          throw new Error(`SEO props must be static strings in ${filename}`);
        }
        entry[attribute.name.getText(ast)] = attribute.initializer.text;
      }
      for (const key of ['title', 'description', 'url']) {
        if (!entry[key]) throw new Error(`Missing SEO ${key} in ${filename}`);
      }
      const url = new URL(entry.url);
      if (url.origin !== SITE_URL || url.search || url.hash || (url.pathname !== '/' && url.pathname.endsWith('/'))) {
        throw new Error(`Invalid canonical URL in ${filename}: ${entry.url}`);
      }
      entry.path = url.pathname;
      entries.push(entry);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return entries;
}

export {escapeHtml,applyMetadata} from './html-metadata.mjs';
