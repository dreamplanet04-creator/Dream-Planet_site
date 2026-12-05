import { readFile } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export type FrontendSource = {
  destinations: unknown[];
  packages: unknown[];
  departureCities: unknown[];
  images: { key: string; sourcePath: string }[];
};

const frontendRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../creative-reference-studio-manthan",
);

function sourceError(sourceFile: ts.SourceFile, node: ts.Node, message: string): Error {
  const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
  return new Error(
    `${sourceFile.fileName}:${line + 1}:${character + 1}: ${message} (${node.getText(sourceFile)})`,
  );
}

function readStaticPropertyName(
  sourceFile: ts.SourceFile,
  name: ts.PropertyName,
): string {
  if (ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  if (ts.isComputedPropertyName(name)) {
    const expression = name.expression;
    if (
      ts.isStringLiteralLike(expression) ||
      ts.isNumericLiteral(expression)
    ) {
      return expression.text;
    }
  }
  throw sourceError(sourceFile, name, "Computed or dynamic property names are unsupported.");
}

function readLiteral(sourceFile: ts.SourceFile, node: ts.Expression): unknown {
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isTypeAssertionExpression(node) ||
    ts.isSatisfiesExpression(node)
  ) {
    return readLiteral(sourceFile, node.expression);
  }
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNumericLiteral(node)) {
    const value = Number(node.text.replaceAll("_", ""));
    if (!Number.isFinite(value)) {
      throw sourceError(sourceFile, node, "Numeric literal is not a finite number.");
    }
    return value;
  }
  if (ts.isPrefixUnaryExpression(node)) {
    if (
      (node.operator === ts.SyntaxKind.MinusToken ||
        node.operator === ts.SyntaxKind.PlusToken) &&
      ts.isNumericLiteral(node.operand)
    ) {
      const value = Number(node.operand.text.replaceAll("_", ""));
      if (!Number.isFinite(value)) {
        throw sourceError(sourceFile, node, "Numeric literal is not a finite number.");
      }
      return node.operator === ts.SyntaxKind.MinusToken ? -value : value;
    }
  }
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.map((element) => {
      if (!ts.isExpression(element)) {
        throw sourceError(sourceFile, element, "Array spreads and omitted elements are unsupported.");
      }
      return readLiteral(sourceFile, element);
    });
  }
  if (ts.isObjectLiteralExpression(node)) {
    const result: Record<string, unknown> = {};
    for (const property of node.properties) {
      if (!ts.isPropertyAssignment(property)) {
        throw sourceError(
          sourceFile,
          property,
          "Object shorthand properties, methods, and spreads are unsupported in data exports.",
        );
      }
      const key = readStaticPropertyName(sourceFile, property.name);
      if (Object.hasOwn(result, key)) {
        throw sourceError(sourceFile, property.name, `Duplicate property "${key}".`);
      }
      result[key] = readLiteral(sourceFile, property.initializer);
    }
    return result;
  }
  throw sourceError(sourceFile, node, "Dynamic expressions are unsupported in frontend data.");
}

function exportedVariableInitializer(
  sourceFile: ts.SourceFile,
  exportName: string,
): ts.Expression {
  const matches: ts.VariableDeclaration[] = [];
  for (const statement of sourceFile.statements) {
    if (
      !ts.isVariableStatement(statement) ||
      !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      continue;
    }
    for (const declaration of statement.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && declaration.name.text === exportName) {
        matches.push(declaration);
      }
    }
  }

  if (matches.length !== 1) {
    throw new Error(
      `${sourceFile.fileName}: expected one exported declaration named "${exportName}", found ${matches.length}.`,
    );
  }
  const initializer = matches[0]?.initializer;
  if (!initializer) {
    throw new Error(`${sourceFile.fileName}: export "${exportName}" has no initializer.`);
  }
  return initializer;
}

function parseSourceFile(fileName: string, text: string): ts.SourceFile {
  const sourceFile = ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const parseDiagnostics = (
    sourceFile as ts.SourceFile & { parseDiagnostics?: readonly ts.Diagnostic[] }
  ).parseDiagnostics;
  if (!parseDiagnostics) {
    throw new Error(`TypeScript parser did not return diagnostics for ${fileName}.`);
  }
  if (parseDiagnostics.length) {
    const diagnostics = parseDiagnostics
      .map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"))
      .join("\n");
    throw new Error(`Could not parse frontend source ${fileName}:\n${diagnostics}`);
  }
  return sourceFile;
}

export function extractExportedLiteral(
  fileName: string,
  text: string,
  exportName: string,
): unknown {
  const sourceFile = parseSourceFile(fileName, text);
  return readLiteral(sourceFile, exportedVariableInitializer(sourceFile, exportName));
}

function readArrayExport(sourceFile: ts.SourceFile, exportName: string): unknown[] {
  const initializer = exportedVariableInitializer(sourceFile, exportName);
  if (!ts.isArrayLiteralExpression(initializer)) {
    throw sourceError(sourceFile, initializer, `Export "${exportName}" must be an array literal.`);
  }
  const value = readLiteral(sourceFile, initializer);
  if (!Array.isArray(value)) {
    throw sourceError(sourceFile, initializer, `Export "${exportName}" did not evaluate to an array.`);
  }
  return value;
}

function readImageMappings(
  sourceFile: ts.SourceFile,
): { key: string; sourcePath: string }[] {
  const importedAssets = new Map<string, string>();
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
      continue;
    }
    const importName = statement.importClause?.name;
    const assetPath = statement.moduleSpecifier.text.match(/^@\/assets\/(.+)$/)?.[1];
    if (importName && assetPath) {
      if (importedAssets.has(importName.text)) {
        throw sourceError(sourceFile, statement, `Duplicate image import "${importName.text}".`);
      }
      importedAssets.set(importName.text, `src/assets/${assetPath}`);
    }
  }

  const initializer = exportedVariableInitializer(sourceFile, "img");
  if (!ts.isObjectLiteralExpression(initializer)) {
    throw sourceError(sourceFile, initializer, "Image export 'img' must be an object literal.");
  }

  const seenKeys = new Set<string>();
  return initializer.properties.map((property) => {
    let key: string;
    let importName: string;
    if (ts.isShorthandPropertyAssignment(property)) {
      key = property.name.text;
      importName = property.name.text;
    } else if (ts.isPropertyAssignment(property)) {
      key = readStaticPropertyName(sourceFile, property.name);
      if (!ts.isIdentifier(property.initializer)) {
        throw sourceError(sourceFile, property.initializer, "Image mappings must reference imported assets.");
      }
      importName = property.initializer.text;
    } else {
      throw sourceError(sourceFile, property, "Unsupported property in image export.");
    }
    if (seenKeys.has(key)) {
      throw sourceError(sourceFile, property, `Duplicate image key "${key}".`);
    }
    seenKeys.add(key);

    const sourcePath = importedAssets.get(importName);
    if (!sourcePath) {
      throw sourceError(sourceFile, property, `No local asset import found for image key "${key}".`);
    }
    return {
      key,
      sourcePath: relative(frontendRoot, resolve(frontendRoot, sourcePath)).replaceAll("\\", "/"),
    };
  });
}

export async function loadFrontendSource(): Promise<FrontendSource> {
  const dataPath = resolve(frontendRoot, "src/lib/data.ts");
  const imagesPath = resolve(frontendRoot, "src/lib/images.ts");
  const [dataText, imagesText] = await Promise.all([
    readFile(dataPath, "utf8"),
    readFile(imagesPath, "utf8"),
  ]);
  const dataFile = parseSourceFile(dataPath, dataText);
  const imagesFile = parseSourceFile(imagesPath, imagesText);

  return {
    destinations: readArrayExport(dataFile, "destinations"),
    packages: readArrayExport(dataFile, "packages"),
    departureCities: readArrayExport(dataFile, "departureCities"),
    images: readImageMappings(imagesFile),
  };
}
