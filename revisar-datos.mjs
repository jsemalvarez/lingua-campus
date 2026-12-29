/**
 * Que la contraseña cifrada no viaje al navegador (SEC-15). `npm run lint:datos`,
 * que va en el build, después de `prisma generate` —necesita los tipos de la base— y
 * antes de tocar la base.
 *
 * Una página del servidor que pide la persona entera y se la pasa a un componente
 * del navegador manda la fila completa, aunque en pantalla se vea sólo el nombre.
 * Eso no se nota mirando: la pantalla se ve bien. Así que se le pregunta al
 * compilador, que sabe qué trae cada consulta:
 *
 *  - **Páginas, componentes del servidor y rutas de la API:** ningún `await`
 *    puede traer la contraseña, llegue o no al navegador. Se mira en el origen
 *    porque más adelante el tipo se pierde en un `any`.
 *  - **Acciones (`"use server"`):** adentro pueden leerla, para compararla o
 *    cambiarla. Lo que no pueden es devolverla.
 *
 * `src/lib` queda afuera: es donde se ingresa y se cambia la contraseña. Si una
 * función de ahí la devolviera, se frena en la página que la llama.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const SECRETS = new Set(["password", "tokenHash"]);
const MAX_DEPTH = 8;

const root = path.dirname(fileURLToPath(import.meta.url));
const src = `${root.replaceAll("\\", "/")}/src/`;
const { config } = ts.readConfigFile(path.join(root, "tsconfig.json"), ts.sys.readFile);
const { fileNames, options } = ts.parseJsonConfigFileContent(config, ts.sys, root);
const program = ts.createProgram(fileNames.filter(file => file.startsWith(src)), { ...options, noEmit: true });
const checker = program.getTypeChecker();

/** El camino hasta el primer secreto que trae un tipo, o `null` si no trae ninguno. */
function secretPath(type, depth = 0, seen = new Set()) {
    if (depth > MAX_DEPTH || seen.has(type)) return null;
    seen.add(type);

    if (type.isUnionOrIntersection()) return firstPath(type.types, t => secretPath(t, depth, seen));
    if (!(type.flags & ts.TypeFlags.Object) || type.getCallSignatures().length) return null;

    const promised = checker.getPromisedTypeOfPromise(type);
    if (promised) return secretPath(promised, depth, seen);
    if (checker.isArrayType(type) || checker.isTupleType(type)) {
        return firstPath(checker.getTypeArguments(type), t => secretPath(t, depth + 1, seen));
    }

    const properties = checker.getPropertiesOfType(type);
    const secret = properties.find(property => SECRETS.has(property.name));
    if (secret) return secret.name;
    return firstPath(properties, property => {
        const rest = secretPath(checker.getTypeOfSymbol(property), depth + 1, seen);
        return rest && `${property.name}.${rest}`;
    });
}

function firstPath(items, find) {
    for (const item of items) {
        const found = find(item);
        if (found) return found;
    }
    return null;
}

const hasDirective = (sourceFile, directive) => sourceFile.statements.some(statement =>
    ts.isExpressionStatement(statement) && ts.isStringLiteral(statement.expression) && statement.expression.text === directive);

const problems = [];
function report(node, message) {
    const sourceFile = node.getSourceFile();
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart());
    problems.push(`${path.relative(root, sourceFile.fileName).replaceAll("\\", "/")}:${line + 1}  ${message}`);
}

/** Lo que devuelve cada función exportada de un archivo de acciones. */
function checkActions(sourceFile) {
    const module = checker.getSymbolAtLocation(sourceFile);
    for (const action of module ? checker.getExportsOfModule(module) : []) {
        const declaration = action.valueDeclaration;
        if (!declaration) continue;
        const found = firstPath(
            checker.getTypeOfSymbolAtLocation(action, declaration).getCallSignatures(),
            signature => secretPath(signature.getReturnType()));
        if (found) report(declaration, `la acción ${action.name} devuelve \`${found}\``);
    }
}

/** Cada `await` que trae un secreto. */
function checkAwaits(node, onFound) {
    if (ts.isAwaitExpression(node)) {
        const found = secretPath(checker.getTypeAtLocation(node));
        if (found) onFound(node, found);
    }
    ts.forEachChild(node, child => checkAwaits(child, onFound));
}

// El ingreso lee la contraseña. Si acá no se la ve, es que faltan los tipos de la
// base (`prisma generate`): todo sería `any` y el control pasaría sin mirar nada.
let seesTypes = false;
checkAwaits(program.getSourceFile(`${src}lib/auth.ts`), () => { seesTypes = true; });
if (!seesTypes) {
    console.error("No se ven los tipos de la base. Corré `npx prisma generate` y volvé a probar.");
    process.exit(1);
}

for (const sourceFile of program.getSourceFiles()) {
    if (sourceFile.isDeclarationFile || !sourceFile.fileName.startsWith(src)) continue;
    if (sourceFile.fileName.startsWith(`${src}lib/`) || hasDirective(sourceFile, "use client")) continue;
    if (hasDirective(sourceFile, "use server")) checkActions(sourceFile);
    else checkAwaits(sourceFile, (node, found) => report(node, `la consulta trae \`${found}\``));
}

if (problems.length) {
    console.error(`${problems.join("\n")}\n\nLa contraseña cifrada puede terminar en el navegador: pedí con \`select\` sólo los campos que se usan (SEC-15).`);
    process.exit(1);
}
