/* ══════════════════════════════════════════════════════════════════════
   PYMINI — un interprète Python, écrit à la main.

   Pourquoi pas le vrai Python. Le porter demanderait MicroPython ou
   Pyodide en WebAssembly : dix à trente mégaoctets, du même ordre que le
   compilateur C de l'atelier. L'atelier C les paie parce qu'un programme C se
   compile ou ne se compile pas — il n'y a pas de demi-compilateur. Un exercice
   de Python de première année, lui, tient dans un sous-ensemble qu'on
   peut écrire : variables, calcul, chaînes, listes, conditions, boucles,
   fonctions. C'est ce qui est fait ici.

   La règle que cela impose : DIRE CE QUI MANQUE. Un programme qui emploie
   une construction absente reçoit une phrase qui la nomme, jamais un
   résultat faux. Les modules qui manquent : refusés,
   et nommés. Les modules math, random et time sont entrés le 15 déc. 2026.

   Les classes sont entrées le 2 novembre 2026 : sans elles, tout le
   chapitre de programmation objet était refusé — mesuré, 28 programmes
   sur les 126 qui tournent en vrai Python. Avec elles : l'héritage
   (multiple compris, dans l'ordre de Python), super(), @property et son
   setter, @staticmethod, @classmethod, les attributs « privés » renommés
   comme Python les renomme, __str__, __repr__, __eq__ et les autres
   méthodes spéciales courantes, et les exceptions qu'on dérive soi-même.

   Les générateurs sont entrés le 20 décembre 2026 : yield, yield from,
   send(), close(), next(), iter(), les expressions génératrices, et
   enumerate/zip/map/filter qui restent paresseux sur un générateur.

   Le 20 décembre 2026, mesuré contre le vrai Python sur les 175
   programmes d'exercices qui tournent sans fichier : 173 identiques. Ce
   jour-là sont entrés les comparaisons enchaînées (« 0 <= note <= 20 »
   était lu « (0 <= note) <= 20 »), les textes collés (« "a" f"{b}" »),
   « premier, *reste = … », le module datetime, le moins unaire d'un
   objet (__neg__), le message de Python dans « except … as e », et
   l'ordre exact de Python pour les ensembles d'entiers. Les deux écarts
   restants ne se corrigent pas : l'ordre d'un ensemble de textes, que
   Python change lui-même à chaque lancement, et l'ordre des __del__ à
   la toute fin du programme, qui tient à la mécanique interne de Python.

   Trois parties, comme tout interprète : un lecteur qui découpe le texte
   en jetons (et qui gère l'INDENTATION, ce qui est la particularité de
   Python), un analyseur qui en fait un arbre, un évaluateur qui le
   parcourt.
   ══════════════════════════════════════════════════════════════════════ */
/* JaziraCircuit Studio : copie de PyMini, un interprète Python écrit à la
   main (licence MIT, même auteur). Ajouts pour la carte :
   - un mode pas à pas (option « pas ») : chaque instruction est un point
     d'arrêt, pour que sleep() laisse avancer le temps simulé ;
   - import et from … import, pour les modules de la carte et les
     fichiers du projet (option « modules ») ;
   - des sorties au fil de l'eau, sans limite de lignes, en mode pas à pas ;
   - async def, await et async with, joués par l'ordonnanceur de
     micro-async.js. Chaque instruction d'une tâche reste un point d'arrêt. */
(function (racine) {
  "use strict";

  /* ── 1. Le lecteur ────────────────────────────────────────────────
     L'indentation EST la syntaxe. On tient une pile de colonnes : une
     ligne plus indentée ouvre un bloc, une ligne moins indentée en ferme
     autant qu'il faut. Une indentation qui ne retombe sur aucune colonne
     connue est une faute, et c'est celle que tout débutant fait. */
  const MOTS = new Set(["if", "elif", "else", "while", "for", "in", "def",
    "return", "break", "continue", "and", "or", "not", "True", "False",
    "None", "pass", "import", "from", "class", "try", "except", "finally",
    "with", "lambda", "global", "nonlocal", "yield", "raise", "assert",
    "del", "is", "as", "async", "await"]);

  /* « | & ^ » servent aux ensembles (union, intersection, différence
     symétrique) ; « |= &= ^= -= » à leur version qui affecte. Ils étaient
     absents, si bien qu'un « ports_actifs & ports_autorises » — un
     calcul d'ensembles très courant — ne se lisait même pas. */
  /* « @ » ouvre un décorateur : « @property » au-dessus d'une méthode. */
  const OPS = ["<<=", ">>=", "**=", "//=", "...", "<<", ">>", "~", "**", "//", "==", "!=", "<=", ">=",
    "+=", "-=", "*=", "/=", "%=", "|=", "&=", "^=", "->",
    "(", ")", "[", "]", "{", "}", ",",
    ":", ".", "+", "-", "*", "/", "%", "<", ">", "=", ";", "|", "&", "^", "@"];

  /* La classe de l'erreur, en plus du message. Elle ne change rien à
     l'affichage — mais elle est ce que « except ValueError » regarde,
     et sans elle un programme qui gère ses erreurs ne peut pas distinguer
     deux pannes. Par défaut : « Exception ». */
  /* « python » : le message de Python lui-même, en anglais. Le message
     en français reste celui qu'on AFFICHE quand l'erreur arrête le
     programme ; mais un programme qui l'attrape et l'écrit
     (« except ValueError as e: print(e) ») doit écrire ce que Python
     écrit, puisque c'est la sortie que le cours montre (20 déc. 2026). */
  function ErreurPy(message, ligne, classe, python) {
    this.message = message;
    this.ligne = ligne;
    this.classe = classe || "Exception";
    this.estPy = true;
    if (python !== undefined) this.python = python;
  }

  /* Les deux marques de la chaîne à trois guillemets, nommées pour ne
     pas avoir à les écrire dans une chaîne qui les contient. */
  const TRIPLE_D = String.fromCharCode(34, 34, 34);
  const TRIPLE_S = String.fromCharCode(39, 39, 39);

  function lire(src) {
    const jetons = [];
    let octetsLus = false;
    const lignes = src.replace(/\r\n?/g, "\n").split("\n");
    const pile = [0];
    let profParen = 0;
    for (let i = 0; i < lignes.length; i++) {
      const brute = lignes[i];
      const num = i + 1;
      if (/^\s*(#.*)?$/.test(brute)) continue;          // ligne vide ou commentaire
      let col = 0;
      while (col < brute.length && (brute[col] === " " || brute[col] === "\t")) {
        col += brute[col] === "\t" ? 4 : 1;
      }
      if (brute.indexOf("\t") >= 0 && brute.indexOf("\t") < col) {
        throw new ErreurPy("Tabulation dans l'indentation : Python ne les mélange pas "
          + "avec les espaces. Utilisez quatre espaces.", num);
      }
      if (profParen === 0) {
        if (col > pile[pile.length - 1]) {
          pile.push(col);
          jetons.push({ t: "INDENT", l: num });
        } else {
          while (col < pile[pile.length - 1]) {
            pile.pop();
            jetons.push({ t: "DEDENT", l: num });
          }
          if (col !== pile[pile.length - 1]) {
            throw new ErreurPy("Indentation inattendue : cette ligne ne retombe sur "
              + "aucun bloc ouvert.", num);
          }
        }
      }
      let p = col;
      let texte = brute;
      while (p < texte.length) {
        const c = texte[p];
        if (c === " " || c === "\t") { p++; continue; }
        if (c === "#") break;
        /* La chaîne à TROIS guillemets. Elle peut courir sur plusieurs
           lignes — une exception dans un lecteur qui travaille ligne par
           ligne : on avance alors l'indice de la boucle extérieure
           jusqu'à la ligne de fermeture, et l'on reprend la lecture
           après elle.

           C'est elle qui porte les « docstrings » — la phrase sous le
           « def » qui dit ce que fait la fonction. Elles sont dans tous
           les corrigés, et sans elles une fonction juste était refusée. */
        if (texte.startsWith(TRIPLE_D, p) || texte.startsWith(TRIPLE_S, p)) {
          const marque = texte.substr(p, 3);
          let reste = texte.slice(p + 3);
          let val = "";
          let k = i;
          let fin = reste.indexOf(marque);
          while (fin < 0) {
            val += reste + "\n";
            k++;
            if (k >= lignes.length) {
              throw new ErreurPy("Chaîne à trois guillemets non refermée.", num);
            }
            reste = lignes[k];
            fin = reste.indexOf(marque);
          }
          val += reste.slice(0, fin);
          jetons.push({ t: "CHAINE", v: val, l: num });
          /* On reprend juste après la fermeture : si elle était sur une
             autre ligne, c'est cette ligne-là que l'on finit de lire, et
             la boucle extérieure continuera en dessous. L'indentation,
             elle, a déjà été calculée pour la ligne d'OUVERTURE — c'est
             la bonne, puisqu'on est toujours dans la même instruction. */
          i = k;
          texte = reste.slice(fin + 3);
          p = 0;
          continue;
        }
        /* La f-chaîne. On repère le « f » collé au guillemet, et on
           garde le texte BRUT : les accolades n'ont de sens qu'au moment
           de l'analyse, et les échappements de l'expression intérieure
           ne doivent pas être traités deux fois. */
        if ((c === "f" || c === "F") && (texte[p + 1] === '"' || texte[p + 1] === "'")) {
          const guil = texte[p + 1];
          let q = p + 2, brut = "";
          while (q < texte.length && texte[q] !== guil) {
            if (texte[q] === "\\") { brut += texte[q] + (texte[q + 1] || ""); q += 2; }
            else { brut += texte[q]; q++; }
          }
          if (q >= texte.length) throw new ErreurPy("Guillemet non refermé.", num);
          jetons.push({ t: "FCHAINE", v: brut, l: num });
          p = q + 1; continue;
        }
        /* JaziraCircuit : b"…" donne des octets. */
        const octal = (c === "b" || c === "B") && (texte[p + 1] === '"' || texte[p + 1] === "'")
          && !/[A-Za-z0-9_]/.test(texte[p - 1] || "");
        if (octal) { octetsLus = true; p++; continue; }
        if (c === '"' || c === "'") {
          let q = p + 1, val = "";
          while (q < texte.length && texte[q] !== c) {
            if (texte[q] === "\\") {
              const n = texte[q + 1];
              /* JaziraCircuit : \x41, \u00e9, \0. */
              const code = texte.slice(q + 1).match(/^(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4})|([0-7]{1,3}))/);
              if (code && !(code[2] && octetsLus)) {
                val += String.fromCharCode(code[3] ? parseInt(code[3], 8) & 255 : parseInt(code[1] || code[2], 16));
                q += 1 + code[0].length; continue;
              }
              val += n === "n" ? "\n" : n === "t" ? "\t" : n === "r" ? "\r" : n === "\\" ? "\\"
                   : n === '"' ? '"' : n === "'" ? "'" : "\\" + n;
              q += 2;
            } else { val += texte[q]; q++; }
          }
          if (q >= texte.length) {
            throw new ErreurPy("Guillemet non refermé.", num);
          }
          if (octetsLus && /[^\u0000-\u00ff]/.test(val)) throw new ErreurPy("Des octets b\"…\" ne contiennent que des caractères simples, sans accent.", num, "SyntaxError");
          jetons.push({ t: "CHAINE", v: val, l: num, octets: octetsLus });
          octetsLus = false;
          p = q + 1; continue;
        }
        /* JaziraCircuit : 0x1F, 0b101 et 0o17. */
        const base = texte.slice(p).match(/^0(?:[xX][0-9a-fA-F_]+|[bB][01_]+|[oO][0-7_]+)/);
        if (base) {
          jetons.push({ t: "NOMBRE", v: Number(base[0].replace(/_/g, "")), entier: true, l: num });
          p += base[0].length; continue;
        }
        if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(texte[p + 1] || ""))) {
          let q = p;
          while (q < texte.length && /[0-9._]/.test(texte[q])) q++;
          if (texte[q] === "e" || texte[q] === "E") {
            q++;
            if (texte[q] === "+" || texte[q] === "-") q++;
            while (q < texte.length && /[0-9]/.test(texte[q])) q++;
          }
          const brut = texte.slice(p, q).replace(/_/g, "");
          /* « 2j » : un imaginaire pur, comme en Python (15 déc. 2026) */
          if ((texte[q] === "j" || texte[q] === "J") && !/[A-Za-z0-9_]/.test(texte[q + 1] || "")) {
            jetons.push({ t: "NOMBRE", v: parseFloat(brut), entier: false, imag: true, l: num });
            p = q + 1; continue;
          }
          jetons.push({ t: "NOMBRE", v: parseFloat(brut),
                        entier: !/[.eE]/.test(brut), l: num });
          p = q; continue;
        }
        if (/[A-Za-z_À-ɏ]/.test(c)) {
          let q = p;
          while (q < texte.length && /[A-Za-z0-9_À-ɏ]/.test(texte[q])) q++;
          const mot = texte.slice(p, q);
          jetons.push({ t: MOTS.has(mot) ? "MOT" : "NOM", v: mot, l: num });
          p = q; continue;
        }
        /* L'antislash en fin de ligne : l'instruction continue sur la
           ligne suivante. C'est l'écriture des longues conditions des
           corrigés — « if (a and b) \ » puis « or (c and d): ». La ligne
           suivante est collée à celle-ci, et son retrait ne compte pas :
           c'est la même instruction. */
        if (c === "\\" && !texte.slice(p + 1).trim() && i + 1 < lignes.length) {
          i++;
          texte = texte.slice(0, p) + " " + lignes[i];
          continue;
        }
        const op = OPS.find((o) => texte.startsWith(o, p));
        if (!op) {
          throw new ErreurPy("Caractère que je ne sais pas lire : « " + c + " ».", num);
        }
        if (op === "(" || op === "[" || op === "{") profParen++;
        if (op === ")" || op === "]" || op === "}") profParen = Math.max(0, profParen - 1);
        jetons.push({ t: "OP", v: op, l: num });
        p += op.length;
      }
      if (profParen === 0) jetons.push({ t: "FIN", l: num });
    }
    while (pile.length > 1) { pile.pop(); jetons.push({ t: "DEDENT", l: lignes.length }); }
    jetons.push({ t: "EOF", l: lignes.length });
    return jetons;
  }

  /* ── 2. L'analyseur ───────────────────────────────────────────────
     Descente récursive pour les instructions, précédences pour les
     expressions. Les constructions hors du cours sont REFUSÉES ICI, avec
     leur nom : c'est le seul endroit où l'on sait encore ce que l'élève a
     écrit, et donc le seul où l'on peut le lui dire clairement. */
  const HORS_COURS = {
  };

  function analyser(jetons, classesDehors) {
    let i = 0;
    const voir = (d) => jetons[i + (d || 0)];
    const estOp = (v, d) => { const j = voir(d); return j.t === "OP" && j.v === v; };
    const estMot = (v, d) => { const j = voir(d); return j.t === "MOT" && j.v === v; };
    function manger(t, v) {
      const j = voir();
      if (j.t !== t || (v !== undefined && j.v !== v)) {
        throw new ErreurPy("J'attendais « " + (v || t) + " » et je trouve « "
          + (j.v !== undefined ? j.v : j.t) + " ».", j.l);
      }
      i++;
      return j;
    }
    function refusSiHorsCours(j) {
      if (j.t === "MOT" && HORS_COURS[j.v]) {
        throw new ErreurPy("Cet interprète ne connaît pas " + HORS_COURS[j.v]
          + ". Il couvre le Python du cours : variables, calcul, chaînes, listes, "
          + "conditions, boucles, fonctions, classes, et les modules math, random "
          + "et time.", j.l);
      }
    }

    /* Les noms « privés » : dans le corps d'une classe, Python renomme
       tout attribut qui commence par deux soulignés (sans en finir par
       deux) en « _Classe__nom ». C'est ce qui rend « compte.__solde »
       introuvable depuis l'extérieur — et c'est ce que le cours fait
       constater. Le renommage se fait au texte, donc ici. */
    const classes = classesDehors ? classesDehors.slice() : [];
    function prive(nom) {
      if (!classes.length || !/^__/.test(nom) || /__$/.test(nom)) return nom;
      return "_" + classes[classes.length - 1].replace(/^_+/, "") + nom;
    }

    /* Une cible de « for » : un nom, ou un groupe entre parenthèses —
       « for i, (nom, note) in enumerate(eleves) ». */
    function cibleSimple() {
      if (estOp("(")) {
        const l = manger("OP").l;
        const el = [cibleSimple()];
        while (estOp(",")) { manger("OP"); if (estOp(")")) break; el.push(cibleSimple()); }
        manger("OP", ")");
        return { k: "cibles", el, l };
      }
      const j = manger("NOM");
      return { k: "nom", v: j.v, l: j.l };
    }
    function cibleFor() {
      const el = [cibleSimple()];
      while (estOp(",")) { manger("OP"); el.push(cibleSimple()); }
      return el.length === 1 ? el[0] : { k: "cibles", el, l: el[0].l };
    }

    /* Les clauses d'une compréhension, après la valeur : un ou plusieurs
       « for … in … », chacun suivi de ses « if ». La source et le filtre
       s'arrêtent avant le ternaire (« ou() » et non « expr() ») : sinon
       « [x for x in r if x > 0] » lirait « x if x > 0 » et réclamerait
       un « else ». */
    function clauses() {
      const cl = [];
      while (estMot("for")) {
        manger("MOT");
        const cible = cibleFor();
        manger("MOT", "in");
        const source = ou();
        const filtres = [];
        while (estMot("if")) { manger("MOT"); filtres.push(ou()); }
        cl.push({ cible, source, filtres });
      }
      return cl;
    }

    /* Les expressions, de la plus faible précédence à la plus forte. */
    function expr() {
      /* « yield v », « yield », « yield from g » : la valeur que rend
         un générateur à chaque tour (20 déc. 2026). */
      if (estMot("yield")) {
        const l = manger("MOT").l;
        if (estMot("from")) { manger("MOT"); return { k: "yield", depuis: true, e: expr(), l }; }
        const j = voir();
        if (j.t === "FIN" || j.t === "EOF" || j.t === "DEDENT" || estOp(")") || estOp("]")
            || estOp("}") || estOp(";")) return { k: "yield", e: null, l };
        let v = expr();
        if (estOp(",")) {
          const el = [v];
          while (estOp(",")) { manger("OP"); if (voir().t === "FIN" || estOp(")")) break; el.push(expr()); }
          v = { k: "tuple", el, l };
        }
        return { k: "yield", e: v, l };
      }
      const e = ou();
      /* « a if condition else b » — l'expression conditionnelle. Elle est
         partout dans les corrigés, et sans elle une ligne juste est
         refusée. Elle se lit APRÈS la valeur, ce qui est l'ordre de
         Python et de personne d'autre. */
      if (estMot("if")) {
        const l = manger("MOT").l;
        const cond = ou();
        if (!estMot("else")) {
          throw new ErreurPy("« a if condition » veut toujours son « else b ».", l);
        }
        manger("MOT");
        return { k: "ternaire", cond, oui: e, non: expr(), l };
      }
      return e;
    }
    function ou() {
      let g = et();
      while (estMot("or")) { const l = manger("MOT").l; g = { k: "ou", g, d: et(), l }; }
      return g;
    }
    function et() {
      let g = non();
      while (estMot("and")) { const l = manger("MOT").l; g = { k: "et", g, d: non(), l }; }
      return g;
    }
    function non() {
      if (estMot("not")) { const l = manger("MOT").l; return { k: "non", e: non(), l }; }
      return comparaison();
    }
    /* Les comparaisons, ENCHAÎNÉES comme en Python : « 0 <= note <= 20 »
       veut dire « 0 <= note and note <= 20 », et non « (0 <= note) <= 20 »,
       qui vaudrait True pour une note de 25 (True vaut 1, et 1 <= 20).
       C'était le cas ici jusqu'au 20 déc. 2026 : trouvé en écrivant le
       module datetime, où « 1 <= m <= 12 » laissait passer le mois 13.
       Chaque maillon est gardé à part ; le terme du milieu n'est calculé
       qu'une fois, et la chaîne s'arrête au premier maillon faux. */
    function comparaison() {
      const premier = ouBinaire();
      const maillons = [];
      while (true) {
        const j = voir();
        let fab = null;
        if (j.t === "OP" && ["==", "!=", "<", ">", "<=", ">="].indexOf(j.v) >= 0) {
          i++; fab = (g, d) => ({ k: "comp", op: j.v, g, d, l: j.l });
        } else if (j.t === "MOT" && j.v === "in") {
          i++; fab = (g, d) => ({ k: "dans", g, d, l: j.l });
        } else if (j.t === "MOT" && j.v === "not" && estMot("in", 1)) {
          i += 2; fab = (g, d) => ({ k: "non", e: { k: "dans", g, d, l: j.l }, l: j.l });
        } else if (j.t === "MOT" && j.v === "is") {
          /* « is » demande si c'est le MÊME objet, « == » s'ils ont la
             même valeur. En pratique on ne l'écrit que pour None —
             « x is None » — et c'est pour cela qu'il manquait. */
          i++;
          if (estMot("not")) { i++; fab = (g, d) => ({ k: "non", e: { k: "memeque", g, d, l: j.l }, l: j.l }); }
          else fab = (g, d) => ({ k: "memeque", g, d, l: j.l });
        } else break;
        maillons.push({ fab, d: ouBinaire() });
      }
      if (!maillons.length) return premier;
      if (maillons.length === 1) return maillons[0].fab(premier, maillons[0].d);
      return { k: "comparaisons", premier, maillons, l: premier.l };
    }
    /* Les trois opérateurs d'ensembles, dans l'ordre de précédence de
       Python : « | » plus faible que « ^ », lui-même plus faible que
       « & ». Entre la comparaison et l'addition, comme dans le vrai
       langage — « a | b == c » se lit donc « a | (b == c) »… non :
       justement, la comparaison est AU-DESSUS, donc « (a|b) == c ». */
    function ouBinaire() {
      let g = ouExclusif();
      while (estOp("|")) { const j = manger("OP"); g = { k: "bin", op: "|", g, d: ouExclusif(), l: j.l }; }
      return g;
    }
    function ouExclusif() {
      let g = etBinaire();
      while (estOp("^")) { const j = manger("OP"); g = { k: "bin", op: "^", g, d: etBinaire(), l: j.l }; }
      return g;
    }
    function etBinaire() {
      let g = decalage();
      while (estOp("&")) { const j = manger("OP"); g = { k: "bin", op: "&", g, d: decalage(), l: j.l }; }
      return g;
    }
    /* JaziraCircuit : « << » et « >> », entre « & » et l'addition. */
    function decalage() {
      let g = somme();
      while (estOp("<<") || estOp(">>")) {
        const j = manger("OP"); g = { k: "bin", op: j.v, g, d: somme(), l: j.l };
      }
      return g;
    }
    function somme() {
      let g = produit();
      while (estOp("+") || estOp("-")) {
        const j = manger("OP"); g = { k: "bin", op: j.v, g, d: produit(), l: j.l };
      }
      return g;
    }
    function produit() {
      let g = unaire();
      while (estOp("*") || estOp("/") || estOp("//") || estOp("%")) {
        const j = manger("OP"); g = { k: "bin", op: j.v, g, d: unaire(), l: j.l };
      }
      return g;
    }
    function unaire() {
      if (estOp("-")) { const l = manger("OP").l; return { k: "moins", e: unaire(), l }; }
      if (estOp("+")) { manger("OP"); return unaire(); }
      /* JaziraCircuit : « ~x » vaut -x - 1. */
      if (estOp("~")) {
        const l = manger("OP").l;
        return { k: "bin", op: "~", g: unaire(), d: { k: "nombre", v: 0, entier: true, l }, l };
      }
      return puissance();
    }
    function puissance() {
      const g = suffixe();
      if (estOp("**")) { const l = manger("OP").l; return { k: "bin", op: "**", g, d: unaire(), l }; }
      return g;
    }
    function suffixe() {
      /* JaziraCircuit : « await f() ». */
      if (estMot("await")) { const l = manger("MOT").l; return { k: "attendre", e: suffixe(), l }; }
      let e = primaire();
      while (true) {
        if (estOp("(")) {
          const l = manger("OP").l;
          const args = [];
          const nommes = {};
          /* Les arguments NOMMÉS : « print(x, end=" ") », « round(v,
             ndigits=2) », « sorted(l, reverse=True) ». Ils se
             reconnaissent à « NOM = » — et pas « NOM == », d'où le
             contrôle sur le jeton suivant. Sans eux, le « end=" " » qui
             est dans tous les corrigés faisait tomber la ligne. */
          /* « *liste » étale une suite en arguments, « **d » un
             dictionnaire en arguments nommés : print(*notes). */
          const unArg = () => {
            if (voir().t === "NOM" && estOp("=", 1)) {
              const nom = manger("NOM").v;
              manger("OP", "=");
              nommes[nom] = expr();
              return;
            }
            if (estOp("*")) { manger("OP"); args.push({ k: "etoile", e: expr(), l }); return; }
            if (estOp("**")) { manger("OP"); args.push({ k: "etoile2", e: expr(), l }); return; }
            args.push(expr());
          };
          if (!estOp(")")) {
            unArg();
            /* « sum(n * n for n in notes) » : une expression génératrice,
               seul argument, sans crochets. Elle est calculée d'un coup,
               comme une liste — ce qui revient au même pour sum, min,
               max, any, all, sorted ou list. */
            if (estMot("for") && args.length === 1) {
              args[0] = { k: "comprehension", genre: "generateur", valeur: args[0], clauses: clauses(), l };
            }
            while (estOp(",")) { manger("OP"); if (estOp(")")) break; unArg(); }
          }
          manger("OP", ")");
          e = { k: "appel", f: e, args, nommes, l };
        } else if (estOp("[")) {
          const l = manger("OP").l;
          const partie = () => {
            let a = null, b = null, pas = null, tranche = false;
            if (!estOp(":")) a = expr();
            if (estOp(":")) {
              tranche = true; manger("OP");
              if (!estOp("]") && !estOp(":") && !estOp(",")) b = expr();
              if (estOp(":")) { manger("OP"); if (!estOp("]") && !estOp(",")) pas = expr(); }
            }
            return { a, b, pas, tranche };
          };
          const parts = [partie()];
          while (estOp(",")) { manger("OP"); if (estOp("]")) break; parts.push(partie()); }
          manger("OP", "]");
          if (parts.length === 1) {
            const p = parts[0];
            e = p.tranche ? { k: "tranche", e, a: p.a, b: p.b, pas: p.pas, l } : { k: "index", e, i: p.a, l };
          } else {
            e = { k: "index", e, i: { k: "parties", parts, l }, l };
          }
        } else if (estOp(".")) {
          const l = manger("OP").l;
          const brut = manger("NOM").v;
          e = { k: "attribut", e, nom: prive(brut), brut, l };
        } else break;
      }
      return e;
    }
    function primaire() {
      const j = voir();
      refusSiHorsCours(j);
      if (j.t === "NOMBRE") { i++; return { k: "nombre", v: j.v, entier: j.entier, imag: j.imag, l: j.l }; }
      /* Deux textes écrits l'un après l'autre se collent, comme en Python :
         « f"Solde : " f"{self.solde} €" » sur deux lignes, entre
         parenthèses, est UN seul texte. Les programmes objet coupent
         souvent ainsi leurs longs messages ; sans cela, sept exercices
         s'arrêtaient sur « J'attendais ) » (mesuré le 20 déc. 2026). */
      if (j.t === "CHAINE" || j.t === "FCHAINE") {
        const lit = (x) => { i++; return x.t === "CHAINE" ? { k: "chaine", v: x.v, l: x.l, octets: x.octets } : decouperF(x.v, x.l); };
        let n = lit(j);
        while (voir() && (voir().t === "CHAINE" || voir().t === "FCHAINE")) {
          const m = lit(voir());
          if (!!n.octets !== !!m.octets) throw new ErreurPy("On ne colle pas des octets b\"…\" et un texte.", n.l, "SyntaxError");
          n = n.k === "chaine" && m.k === "chaine"
            ? { k: "chaine", v: n.v + m.v, l: n.l, octets: n.octets }
            : { k: "fchaine", morceaux: (n.k === "chaine" ? [n] : n.morceaux).concat(m.k === "chaine" ? [m] : m.morceaux), l: n.l };
        }
        return n;
      }
      if (j.t === "NOM") { i++; return { k: "nom", v: j.v, l: j.l }; }
      if (j.t === "MOT" && (j.v === "True" || j.v === "False")) {
        i++; return { k: "bool", v: j.v === "True", l: j.l };
      }
      if (j.t === "MOT" && j.v === "None") { i++; return { k: "rien", l: j.l }; }
      /* « ... » : l'Ellipsis, le « à compléter » qu'on laisse dans un
         corps de fonction pas encore écrit. */
      if (estOp("...")) { i++; return { k: "constante", v: { t: "ellipsis", v: "Ellipsis" }, l: j.l }; }
      /* « lambda x: x[1] » — une fonction d'une expression, sans nom.
         C'est la clé de tri qu'on passe à sorted() : « trier les élèves
         par note » s'écrit sorted(eleves, key=lambda e: e.note). */
      if (j.t === "MOT" && j.v === "lambda") {
        i++;
        const params = [];
        while (!estOp(":")) {
          const p = manger("NOM").v;
          let defaut = null;
          if (estOp("=")) { manger("OP"); defaut = ou(); }
          params.push({ nom: p, defaut });
          if (!estOp(",")) break;
          manger("OP");
        }
        manger("OP", ":");
        return { k: "lambda", params, corps: expr(), l: j.l };
      }
      if (estOp("(")) {
        const l = manger("OP").l;
        /* Le tuple vide : « () ». */
        if (estOp(")")) { manger("OP"); return { k: "tuple", el: [], l }; }
        const premier = expr();
        /* « (x * x for x in L) » : une expression génératrice, paresseuse. */
        if (estMot("for")) {
          const cl = clauses();
          manger("OP", ")");
          return { k: "comprehension", genre: "generateur", valeur: premier, clauses: cl, l };
        }
        if (!estOp(",")) { manger("OP", ")"); return premier; }
        /* Une virgule, et ce n'est plus un simple groupe : c'est un
           TUPLE. Y compris « (1,) » — la virgule finale est ce qui
           distingue le tuple à un élément du nombre entre parenthèses.
           C'est une particularité de Python, et elle se voit ici. */
        const el = [premier];
        while (estOp(",")) {
          manger("OP");
          if (estOp(")")) break;
          el.push(expr());
        }
        manger("OP", ")");
        return { k: "tuple", el, l };
      }
      if (estOp("{")) {
        const l = manger("OP").l;
        /* « {} » est un DICTIONNAIRE vide, pas un ensemble vide. Python
           a choisi ainsi parce que les dictionnaires sont arrivés en
           premier ; l'ensemble vide s'écrit « set() ». */
        if (estOp("}")) { manger("OP"); return { k: "dico", paires: [], l }; }
        const premier = expr();
        if (estOp(":")) {
          manger("OP");
          const paires = [{ cle: premier, val: expr() }];
          /* « {nom: note for nom, note in couples} » */
          if (estMot("for")) {
            const cl = clauses();
            manger("OP", "}");
            return { k: "comprehension", genre: "dico", cle: premier, valeur: paires[0].val, clauses: cl, l };
          }
          while (estOp(",")) {
            manger("OP");
            if (estOp("}")) break;
            const c = expr();
            manger("OP", ":");
            paires.push({ cle: c, val: expr() });
          }
          manger("OP", "}");
          return { k: "dico", paires, l };
        }
        if (estMot("for")) {
          const cl = clauses();
          manger("OP", "}");
          return { k: "comprehension", genre: "ensemble", valeur: premier, clauses: cl, l };
        }
        const el = [premier];
        while (estOp(",")) {
          manger("OP");
          if (estOp("}")) break;
          el.push(expr());
        }
        manger("OP", "}");
        return { k: "ensemble", el, l };
      }
      if (estOp("[")) {
        const l = manger("OP").l;
        const el = [];
        if (!estOp("]")) {
          el.push(expr());
          /* La compréhension : « [x * 2 for x in liste if x > 0] ».
             Elle se reconnaît au « for » qui suit la première
             expression. C'est une boucle écrite à l'envers — la valeur
             d'abord, le parcours ensuite — et elle est partout dans les
             corrigés. */
          if (estMot("for")) {
            const cl = clauses();
            manger("OP", "]");
            return { k: "comprehension", genre: "liste", valeur: el[0], clauses: cl, l };
          }
          while (estOp(",")) { manger("OP"); if (estOp("]")) break; el.push(expr()); }
        }
        manger("OP", "]");
        return { k: "liste", el, l };
      }
      throw new ErreurPy("Je n'attendais pas « " + (j.v !== undefined ? j.v : j.t)
        + " » ici.", j.l);
    }

    /* Une f-chaîne devient une addition de morceaux : du texte, et des
       expressions passées à str(). « f"x={x}" » est donc exactement
       « "x=" + str(x) », et c'est ce que le message d'aide disait
       d'écrire à la main avant que cette fonction n'existe.

       Le format après « : » — « {prix:.2f} », « {nom:>10} » — est
       traduit en « %…f » / « %…s », que l'opérateur « % » sait déjà
       faire. Les deux fonctions se rendent service. */
    function decouperF(brut, l) {
      const morceaux = [];
      let texte = "";
      let p = 0;
      while (p < brut.length) {
        const c = brut[p];
        if (c === "{" && brut[p + 1] === "{") { texte += "{"; p += 2; continue; }
        if (c === "}" && brut[p + 1] === "}") { texte += "}"; p += 2; continue; }
        if (c === "\\") {
          const n = brut[p + 1];
          texte += n === "n" ? "\n" : n === "t" ? "\t" : n === "\\" ? "\\"
                 : n === '"' ? '"' : n === "'" ? "'" : "\\" + n;
          p += 2; continue;
        }
        if (c === "{") {
          /* On cherche l'accolade fermante, en comptant les
             imbrications : « {d[\'a\']} » contient des crochets, et
             « {f(g(x))} » des parenthèses. */
          let q = p + 1, prof = 0, dedans = "";
          while (q < brut.length) {
            const d = brut[q];
            if (d === "(" || d === "[" || d === "{") prof++;
            if (d === ")" || d === "]") prof--;
            if (d === "}" && prof === 0) break;
            if (d === "}") prof--;
            dedans += d; q++;
          }
          if (q >= brut.length) {
            throw new ErreurPy("Accolade non refermée dans la f-chaîne.", l);
          }
          if (texte) { morceaux.push({ k: "chaine", v: texte, l }); texte = ""; }
          /* Le format éventuel, après le premier « : » qui n'est ni dans
             des crochets, ni dans des parenthèses, ni dans une chaîne —
             « {d['a:b']} » et « {l[1:3]} » n'en ont pas. Puis « !r »,
             qui demande repr() au lieu de str(). */
          let format = null, code = dedans, conv = null;
          let prof2 = 0, guil = null;
          for (let q2 = 0; q2 < dedans.length; q2++) {
            const d = dedans[q2];
            if (guil) { if (d === guil) guil = null; continue; }
            if (d === "'" || d === '"') { guil = d; continue; }
            if ("([{".indexOf(d) >= 0) prof2++;
            else if (")]}".indexOf(d) >= 0) prof2--;
            else if (d === ":" && prof2 === 0) { code = dedans.slice(0, q2); format = dedans.slice(q2 + 1); break; }
          }
          const cv = /!([rs])\s*$/.exec(code);
          if (cv) { conv = cv[1]; code = code.slice(0, cv.index); }
          if (!code.trim()) throw new ErreurPy("Accolade vide dans la f-chaîne.", l);
          const sous = analyser(lire(code + "\n"), classes);
          if (sous.length !== 1 || sous[0].k !== "expression") {
            throw new ErreurPy("« " + code + " » n'est pas une expression que je peux "
              + "mettre dans une f-chaîne.", l);
          }
          morceaux.push({ k: "fmorceau", e: sous[0].e, format, conv, l });
          p = q + 1;
          continue;
        }
        texte += c; p++;
      }
      if (texte || !morceaux.length) morceaux.push({ k: "chaine", v: texte, l });
      return { k: "fchaine", morceaux, l };
    }

    /* Les instructions. */
    function bloc() {
      manger("OP", ":");
      /* Le bloc tient parfois sur la MÊME ligne : « if x > 2: break ».
         Python l'autorise pour une ou plusieurs instructions simples
         séparées par « ; ». C'est écrit partout dans les corrigés —
         et c'était refusé ici, ce qui faisait tomber une ligne juste. */
      if (voir().t !== "FIN") {
        const corps = [instruction(true)];
        while (estOp(";")) {
          manger("OP");
          if (voir().t === "FIN") break;
          corps.push(instruction(true));
        }
        manger("FIN");
        return corps;
      }
      manger("FIN");
      manger("INDENT");
      const corps = [];
      while (voir().t !== "DEDENT" && voir().t !== "EOF") corps.push(...ligne());
      if (voir().t === "DEDENT") i++;
      if (!corps.length) throw new ErreurPy("Ce bloc est vide.", voir().l);
      return corps;
    }
    /* Une ligne peut porter plusieurs instructions simples séparées par
       « ; » — « incrementer(); incrementer() ». Une instruction composée
       (if, for, def, class…) consomme elle-même la fin de son bloc. */
    const COMPOSEES = new Set(["si", "tantque", "pour", "def", "classe", "essayer", "avec"]);
    function ligne() {
      const premier = instruction(true);
      if (COMPOSEES.has(premier.k)) return [premier];
      const out = [premier];
      while (estOp(";")) {
        manger("OP");
        if (voir().t === "FIN") break;
        out.push(instruction(true));
      }
      manger("FIN");
      return out;
    }
    function instruction(surUneLigne) {
      /* « surUneLigne » : l'instruction est le corps d'un « if x: … » et
         le FIN appartient à l'appelant, qui doit encore lire les « ; ».
         Sans ce drapeau, la première instruction avalerait la fin de
         ligne et les suivantes seraient perdues. */
      const finir = () => { if (!surUneLigne) manger("FIN"); };
      const j = voir();
      refusSiHorsCours(j);
      /* Les décorateurs : « @property » sur sa ligne, puis la méthode.
         « @f def g » veut dire « g = f(g) », appliqués du bas vers le
         haut — c'est tout, et c'est ce qui rend @x.setter possible. */
      if (estOp("@")) {
        const decorateurs = [];
        while (estOp("@")) {
          manger("OP");
          decorateurs.push(expr());
          manger("FIN");
        }
        if (!estMot("def") && !estMot("class")) {
          throw new ErreurPy("Un décorateur « @ » se pose juste au-dessus d'un « def » "
            + "ou d'une « class ».", voir().l);
        }
        const st = instruction();
        st.decorateurs = decorateurs;
        return st;
      }
      if (j.t === "MOT") {
        if (j.v === "if") {
          i++;
          const cond = expr(), corps = bloc();
          const sinonsi = [];
          let sinon = null;
          while (estMot("elif")) {
            i++;
            const c2 = expr(); sinonsi.push({ cond: c2, corps: bloc() });
          }
          if (estMot("else")) { i++; sinon = bloc(); }
          return { k: "si", cond, corps, sinonsi, sinon, l: j.l };
        }
        if (j.v === "while") {
          i++; const cond = expr(); return { k: "tantque", cond, corps: bloc(), l: j.l };
        }
        if (j.v === "for") {
          i++;
          /* « for cle, valeur in d.items() » : plusieurs noms, et chaque
             élément parcouru est DÉPAQUETÉ dans ces noms. C'est ce qui
             rend .items() et enumerate() utilisables. */
          const cible = cibleFor();
          manger("MOT", "in");
          let source = expr();
          /* « for x in 1, 2, 3 » : un tuple sans parenthèses. */
          if (estOp(",")) {
            const el = [source];
            while (estOp(",")) { manger("OP"); if (estOp(":")) break; el.push(expr()); }
            source = { k: "tuple", el, l: j.l };
          }
          return { k: "pour", cible, source, corps: bloc(), l: j.l };
        }
        /* JaziraCircuit : « async def » et « async with ». */
        if (j.v === "async") {
          i++;
          if (!estMot("def") && !estMot("with")) {
            throw new ErreurPy("« async » se place devant « def » ou « with ».", j.l);
          }
          const st = instruction();
          st.asynchrone = true;
          return st;
        }
        if (j.v === "def") {
          i++;
          const nom = prive(manger("NOM").v);
          manger("OP", "(");
          const params = [];
          if (!estOp(")")) {
            do {
              if (estOp(")")) break;
              /* « *args » : tous les arguments restants dans un tuple.
                 Une fonction comme « total(*args) » était
                 impossible à écrire. « **options » ramasse les
                 arguments nommés en trop dans un dictionnaire. */
              let reste = false, kw = false;
              if (estOp("*")) { manger("OP"); reste = true; }
              else if (estOp("**")) { manger("OP"); kw = true; }
              const p = manger("NOM").v;
              /* « nom: str » — l'annotation de type. Python ne la vérifie
                 pas à l'exécution ; on la lit, et on fait comme lui. */
              if (estOp(":")) { manger("OP"); expr(); }
              let defaut = null;
              if (estOp("=")) { manger("OP"); defaut = expr(); }
              params.push({ nom: p, defaut, reste, kw });
            } while (estOp(",") && manger("OP"));
          }
          manger("OP", ")");
          if (estOp("->")) { manger("OP"); expr(); }      /* « -> float », idem */
          return { k: "def", nom, params, corps: bloc(), l: j.l };
        }
        /* ── class ──
           Le corps d'une classe est un bloc ordinaire, exécuté une fois :
           ses « def » deviennent les méthodes, ses affectations les
           attributs de classe. Les noms privés y sont renommés. */
        if (j.v === "class") {
          i++;
          const nom = manger("NOM").v;
          const bases = [];
          if (estOp("(")) {
            manger("OP");
            while (!estOp(")")) {
              bases.push(expr());
              if (!estOp(",")) break;
              manger("OP");
            }
            manger("OP", ")");
          }
          classes.push(nom);
          let corps;
          try { corps = bloc(); } finally { classes.pop(); }
          return { k: "classe", nom, bases, corps, l: j.l };
        }
        /* ── del ── une variable, une case, une tranche ou un attribut. */
        if (j.v === "del") {
          i++;
          const cibles = [expr()];
          while (estOp(",")) { manger("OP"); cibles.push(expr()); }
          finir();
          for (const c of cibles) {
            if (["nom", "index", "tranche", "attribut"].indexOf(c.k) < 0) {
              throw new ErreurPy("« del » efface une variable, une case de liste ou de "
                + "dictionnaire, ou un attribut.", j.l);
            }
          }
          return { k: "supprimer", cibles, l: j.l };
        }
        /* ── with ── « with open(…) as f: » ferme le fichier en sortant,
           même si une erreur est levée dans le bloc. */
        if (j.v === "with") {
          i++;
          const e = expr();
          let alias = null;
          if (estMot("as")) { i++; alias = cibleSimple(); }
          if (estOp(",")) {
            throw new ErreurPy("Un seul « with … as … » par ligne ici : imbriquez-en "
              + "deux.", j.l);
          }
          return { k: "avec", e, alias, corps: bloc(), l: j.l };
        }
        /* « import math », « import math as m », « from random import
           randint, choice », « from math import * ». Un nom de module
           peut avoir des points : « matplotlib.pyplot ». */
        if (j.v === "import" || j.v === "from") {
          i++;
          const nomModule = () => {
            let m = manger("NOM").v;
            while (estOp(".")) { manger("OP"); m += "." + manger("NOM").v; }
            return m;
          };
          if (j.v === "import") {
            const mods = [];
            do {
              if (mods.length) manger("OP");
              const m = nomModule();
              let alias = null;
              if (estMot("as")) { i++; alias = manger("NOM").v; }
              mods.push([m, alias]);
            } while (estOp(","));
            finir();
            return { k: "importer", mods, l: j.l };
          }
          const m = nomModule();
          manger("MOT", "import");
          if (estOp("*")) { manger("OP"); finir(); return { k: "depuis", m, noms: null, l: j.l }; }
          const par = estOp("(");
          if (par) manger("OP");
          const noms = [];
          do {
            if (noms.length) manger("OP");
            if (par && estOp(")")) break;
            const nom = manger("NOM").v;
            let alias = null;
            if (estMot("as")) { i++; alias = manger("NOM").v; }
            noms.push([nom, alias]);
          } while (estOp(","));
          if (par) manger("OP", ")");
          finir();
          return { k: "depuis", m, noms, l: j.l };
        }
        if (j.v === "global" || j.v === "nonlocal") {
          i++;
          const noms = [manger("NOM").v];
          while (estOp(",")) { manger("OP"); noms.push(manger("NOM").v); }
          finir();
          return { k: j.v === "global" ? "globale" : "nonlocale", noms, l: j.l };
        }
        if (j.v === "assert") {
          i++;
          const cond = expr();
          let msg = null;
          if (estOp(",")) { manger("OP"); msg = expr(); }
          finir();
          return { k: "affirmer", cond, msg, l: j.l };
        }
        if (j.v === "return") {
          i++;
          /* « return a, b » rend un TUPLE sans parenthèses : c'est ainsi
             qu'une fonction Python rend deux valeurs, par exemple
             « return nom, prix ». */
          let e = null;
          if (voir().t !== "FIN" && !estOp(";")) {
            e = expr();
            if (estOp(",")) {
              const el = [e];
              while (estOp(",")) {
                manger("OP");
                if (voir().t === "FIN" || estOp(";")) break;
                el.push(expr());
              }
              e = { k: "tuple", el, l: j.l };
            }
          }
          finir();
          return { k: "retour", e, l: j.l };
        }
        if (j.v === "break" || j.v === "continue" || j.v === "pass") {
          i++; finir();
          return { k: j.v === "pass" ? "rien-faire" : j.v === "break" ? "casser" : "suivant",
                   l: j.l };
        }
        /* ── raise ── */
        if (j.v === "raise") {
          i++;
          let e = null;
          if (voir().t !== "FIN" && !estOp(";")) e = expr();
          finir();
          return { k: "lever", e, l: j.l };
        }
        /* ── try / except / else / finally ──
           Toute la gestion des erreurs repose dessus. « except » sans type attrape
           tout ; « except ValueError as e » attrape une famille et
           nomme l'erreur. */
        if (j.v === "try") {
          i++;
          const essai = bloc();
          const prises = [];
          let sinon = null, enfin = null;
          while (estMot("except")) {
            i++;
            let classe = null, alias = null;
            /* JaziraCircuit : « except asyncio.TimeoutError » : le dernier nom suffit. */
            const nomErreur = () => { let v = manger("NOM").v; while (estOp(".")) { manger("OP"); v = manger("NOM").v; } return v; };
            if (!estOp(":")) {
              /* « except (ValueError, TypeError) as e: » — plusieurs
                 familles d'un coup. La classe est gardée en LISTE. */
              if (estOp("(")) {
                manger("OP");
                classe = [nomErreur()];
                while (estOp(",")) { manger("OP"); if (estOp(")")) break; classe.push(nomErreur()); }
                manger("OP", ")");
              } else classe = [nomErreur()];
              if (estMot("as")) { i++; alias = manger("NOM").v; }
            }
            prises.push({ classe, alias, corps: bloc() });
          }
          if (estMot("else")) { i++; sinon = bloc(); }
          if (estMot("finally")) { i++; enfin = bloc(); }
          if (!prises.length && !enfin) {
            throw new ErreurPy("Un « try » veut au moins un « except » ou un "
              + "« finally ».", j.l);
          }
          return { k: "essayer", essai, prises, sinon, enfin, l: j.l };
        }
      }
      /* Affectation, ou simple expression. « *reste » : une cible étoilée,
         qui ramasse dans une liste tout ce que les autres ne prennent pas
         (« premier, *reste = (1, 2, 3, 4) », chapitre Python). */
      const cibleOuEtoile = () => {
        if (!estOp("*")) return expr();
        const e = voir(); manger("OP");
        return { k: "etoile", e: expr(), l: e.l };
      };
      let cible = cibleOuEtoile();
      /* « a, b = b, a » : plusieurs cibles à gauche, un tuple à droite.
         L'échange de deux variables en une ligne, et le dépaquetage
         d'un tuple rendu par une fonction, passent tous les deux par
         là. */
      if (estOp(",")) {
        const el = [cible];
        while (estOp(",")) {
          manger("OP");
          if (voir().t === "FIN" || estOp("=") || estOp(";")) break;
          el.push(cibleOuEtoile());
        }
        cible = { k: "cibles", el, l: cible.l };
      }
      /* « age: int = 20 » — l'annotation d'une variable. Lue, ignorée,
         comme Python le fait. Sans valeur, elle ne fait rien du tout. */
      if (estOp(":") && (cible.k === "nom" || cible.k === "attribut")) {
        manger("OP");
        expr();
        if (!estOp("=")) { finir(); return { k: "rien-faire", l: j.l }; }
      }
      const o = voir();
      if (o.t === "OP" && ["=", "+=", "-=", "*=", "/=", "//=", "%=", "**=",
                           "|=", "&=", "^=", "<<=", ">>="].indexOf(o.v) >= 0) {
        i++;
        const valeurDroite = () => {
          let val = expr();
          if (estOp(",")) {
            const el = [val];
            while (estOp(",")) {
              manger("OP");
              if (voir().t === "FIN" || estOp(";") || estOp("=")) break;
              el.push(expr());
            }
            val = { k: "tuple", el, l: o.l };
          }
          return val;
        };
        let val = valeurDroite();
        /* « a = b = 0 » : plusieurs cibles pour une même valeur. */
        const autres = [];
        while (o.v === "=" && estOp("=")) {
          manger("OP");
          autres.push(val.k === "tuple" ? { k: "cibles", el: val.el, l: val.l } : val);
          val = valeurDroite();
        }
        finir();
        /* Une cible : un nom, une case, un attribut (« self.nom = nom »),
           ou un groupe qui se dépaquette — y compris imbriqué. */
        const bonne = (c) => c.k === "nom" || c.k === "index" || c.k === "attribut" || (c.k === "tranche" && o.v === "=")
          || ((c.k === "cibles" || c.k === "tuple" || c.k === "liste") && c.el.every(bonne)
              && c.el.filter((x) => x.k === "etoile").length <= 1)
          || (c.k === "etoile" && bonne(c.e));
        for (const c of [cible].concat(autres)) {
          if (c.k === "cibles" && o.v !== "=") {
            throw new ErreurPy("« " + o.v + " » ne s'écrit pas avec plusieurs "
              + "cibles.", o.l);
          }
          if (!bonne(c)) {
            throw new ErreurPy("On ne peut affecter qu'à une variable, à une case de "
              + "liste ou de dictionnaire, ou à un attribut.", o.l);
          }
        }
        return { k: "affecter", cible, autres, op: o.v, val, l: o.l };
      }
      if (cible.k === "cibles") {
        throw new ErreurPy("Une suite d'expressions séparées par des virgules ne fait "
          + "rien toute seule. Un tuple s'écrit entre parenthèses.", cible.l);
      }
      finir();
      return { k: "expression", e: cible, l: j.l };
    }

    const prog = [];
    while (voir().t !== "EOF") {
      if (voir().t === "FIN" || voir().t === "INDENT" || voir().t === "DEDENT") { i++; continue; }
      prog.push(...ligne());
    }
    return prog;
  }

  /* ── 3. Les valeurs ───────────────────────────────────────────────
     Python distingue l'entier du flottant, et cette distinction compte :
     « 7 / 2 » vaut 3.5, « 7 // 2 » vaut 3, et « print(4/2) » écrit « 2.0 »
     et non « 2 ». Un interprète qui rendrait « 2 » ici tromperait sur ce
     que la vraie machine affiche — c'est la faute à ne pas commettre. */
  const Ent = (v) => ({ t: "int", v: Math.trunc(v) });
  const Flo = (v) => ({ t: "float", v });
  /* Le nombre complexe de Python : re + im·j (15 déc. 2026) */
  const Cpx = (re, im) => ({ t: "complex", re, im });
  const Str = (v) => ({ t: "str", v });
  const Bool = (v) => ({ t: "bool", v: !!v });
  const Nul = { t: "none", v: null };
  const Lst = (v) => ({ t: "list", v });
  /* Le tuple porte la même forme que la liste — un tableau — et c'est
     volontaire : tout ce qui LIT une séquence marche sur les deux. Seul
     ce qui ÉCRIT les distingue, et c'est exactement la différence que
     l'on découvre avec eux : un tuple ne se modifie pas. */
  const Tup = (v) => ({ t: "tuple", v });

  /* L'ensemble et le dictionnaire tiennent une Map de JavaScript, qui
     garde l'ordre d'insertion — comme les dictionnaires de Python
     depuis la version 3.7. La clé de la Map est une EMPREINTE de la
     valeur, parce que deux objets {t:"int", v:1} distincts doivent
     compter pour la même clé. L'entrée garde la valeur d'origine, pour
     pouvoir la rendre telle quelle. */
  /* « cp » : l'ordre d'un ensemble, tel que Python le range. Python ne
     garde pas l'ordre d'arrivée : il range chaque élément dans une table
     selon son « hash », et c'est cet ordre-là que print() montre.
     Pour un ensemble d'entiers, cet ordre ne doit rien au hasard (le
     hash d'un entier est l'entier lui-même) : Python affiche
     « {443, 53, 21, 110} » pour « {21, 53, 110, 443, 21} », et qui lit
     autre chose ici croirait s'être trompé (20 déc. 2026).
     La table de CPython est donc refaite ci-dessous, à l'identique :
     taille, sondage, agrandissement, cases « effacées ». Pour un texte, le
     hash change à chaque lancement de Python : l'ordre d'arrivée vaut
     alors autant qu'un autre, et c'est lui qu'on garde.
     cp vaut : un objet (la table), null (pas d'entiers : ordre
     d'arrivée), ou « seq » (pas encore construite : à refaire depuis
     l'ordre d'arrivée, ce qui est exact tant que rien n'a été retiré). */
  const Ens = (m, cp) => ({ t: "set", m: m || new Map(), cp: cp === undefined ? "seq" : cp });
  const EFFACEE = { effacee: true };
  function hashEntier(v) {
    let h = null;
    if (v.t === "bool") h = v.v ? 1 : 0;
    else if ((v.t === "int" || v.t === "float") && Number.isInteger(v.v) && Math.abs(v.v) < 2147483647) h = v.v;
    if (h === -1) h = -2;              /* en CPython, -1 est réservé : hash(-1) vaut -2 */
    return h;
  }
  const cpNeuve = () => ({ mask: 7, fill: 0, used: 0, finger: 0, slots: new Array(8) });
  /* Le sondage de CPython : la case « h & mask », puis jusqu'à neuf
     voisines quand la table le permet, puis un saut brouillé par les
     bits hauts du hash (perturb). */
  function cpSonder(cp, h, arret) {
    const mask = cp.mask;
    let i = h & mask, perturb = BigInt.asUintN(64, BigInt(h));
    for (;;) {
      let j = i, probes = i + 9 <= mask ? 9 : 0;
      for (;;) {
        const r = arret(cp.slots[j], j);
        if (r !== undefined) return r;
        if (probes-- === 0) break;
        j++;
      }
      perturb >>= 5n;
      i = Number((BigInt(i) * 5n + 1n + perturb) & BigInt(mask));
    }
  }
  function cpPoserPropre(cp, e) {
    cpSonder(cp, e.h, (x, j) => { if (x === undefined) { cp.slots[j] = e; return true; } return undefined; });
  }
  function cpRetailler(cp, minused) {
    let taille = 8;
    while (taille <= minused) taille *= 2;
    const vieux = cp.slots;
    cp.slots = new Array(taille); cp.mask = taille - 1;
    for (const e of vieux) if (e && e !== EFFACEE) cpPoserPropre(cp, e);
    cp.fill = cp.used;
  }
  function cpAjouter(cp, h, k) {
    /* Une case effacée croisée en chemin est reprise : la DERNIÈRE avant
       la case vide, sans compter de case de plus ni agrandir. Règle
       relevée dans la table même de Python 3.14 (lue en mémoire, 600
       essais sur 600) : ni « aucune reprise » ni « la première » ne
       collent. */
    let libre = -1;
    cpSonder(cp, h, (x, j) => {
      if (x === undefined) {
        if (libre >= 0) { cp.slots[libre] = { h, k }; cp.used++; return true; }
        cp.slots[j] = { h, k }; cp.fill++; cp.used++;
        if (cp.fill * 5 >= cp.mask * 3) cpRetailler(cp, cp.used > 50000 ? cp.used * 2 : cp.used * 4);
        return true;
      }
      if (x === EFFACEE) { libre = j; return undefined; }
      if (x.h === h && x.k === k) return true;
      return undefined;
    });
  }
  function cpRetirer(cp, h, k) {
    cpSonder(cp, h, (x, j) => {
      if (x === undefined) return true;
      if (x !== EFFACEE && x.h === h && x.k === k) { cp.slots[j] = EFFACEE; cp.used--; return true; }
      return undefined;
    });
  }
  /* set_merge : verser une table dans une autre (copie, union, littéral). */
  function cpFusionner(cp, autre) {
    if (autre.used === 0) return;
    if ((cp.fill + autre.used) * 5 >= cp.mask * 3) cpRetailler(cp, (cp.used + autre.used) * 2);
    if (cp.fill === 0 && cp.mask === autre.mask && autre.fill === autre.used) {
      cp.slots = autre.slots.slice(); cp.fill = cp.used = autre.used; return;
    }
    if (cp.fill === 0) {
      for (const e of autre.slots) if (e && e !== EFFACEE) cpPoserPropre(cp, e);
      cp.fill = cp.used = autre.used; return;
    }
    for (const e of autre.slots) if (e && e !== EFFACEE) cpAjouter(cp, e.h, e.k);
  }
  const cpEntrees = (cp) => cp.slots.filter((e) => e && e !== EFFACEE);
  /* Ajouts un à un, dans l'ordre donné ; null dès qu'un élément n'est pas
     un entier. */
  function cpSequence(valeurs, cle) {
    const cp = cpNeuve();
    for (const v of valeurs) {
      const h = hashEntier(v);
      if (h === null) return null;
      cpAjouter(cp, h, cle(v));
    }
    return cp;
  }
  /* La table d'un ensemble, construite si elle ne l'est pas encore. */
  function cpDe(x) {
    if (x.cp === "seq") {
      const cp = cpNeuve();
      x.cp = cp;
      for (const [k, v] of x.m) {
        const h = hashEntier(v);
        if (h === null) { x.cp = null; break; }
        cpAjouter(cp, h, k);
      }
    }
    return x.cp;
  }
  /* Les éléments d'un ensemble, dans l'ordre où Python les rend. */
  function ordreEns(x) {
    const cp = cpDe(x);
    if (!cp || cp.used !== x.m.size) return [...x.m.values()];
    return cpEntrees(cp).map((e) => x.m.get(e.k));
  }
  /* Ajouter / retirer un élément, table comprise. */
  function ensAjouter(x, cle, v) {
    const cp = cpDe(x);
    x.m.set(cle, v);
    if (!cp) return;
    const h = hashEntier(v);
    if (h === null) { x.cp = null; return; }
    cpAjouter(cp, h, cle);
  }
  function ensRetirer(x, cle) {
    const v = x.m.get(cle);
    const cp = cpDe(x);
    x.m.delete(cle);
    if (cp && v !== undefined) cpRetirer(cp, hashEntier(v), cle);
  }
  /* Un nouvel ensemble, copie de x (set_copy : une fusion dans une table vide). */
  function ensCopie(x) {
    const cp = cpDe(x), r = Ens(new Map(x.m), null);
    if (cp) { r.cp = cpNeuve(); cpFusionner(r.cp, cp); }
    return r;
  }
  const Dic = (m) => ({ t: "dict", m: m || new Map() });

  /* L'empreinte, et le refus qui va avec. Une liste change ; une clé
     qui change casserait la table. Python dit « unhashable type » ;
     ici on le dit en français, et on nomme le remplacement. */
  /* L'exécution en cours, pour les quelques fonctions de ce niveau qui
     doivent appeler du Python : écrire un objet, c'est appeler son
     __str__. Posé par executer(), rendu à la fin. */
  let ACTIF = null;
  const speciale = (x, nom, args) => (ACTIF && x.t === "objet" ? ACTIF.speciale(x, nom, args) : undefined);

  function empreinte(x, l) {
    switch (x.t) {
      case "int": case "float": return "n:" + x.v;
      case "complex": return x.im === 0 ? "n:" + x.re : "c:" + x.re + "," + x.im;
      case "bool": return "n:" + (x.v ? 1 : 0);   /* True == 1, comme en Python */
      case "str": return "s:" + x.v;
      case "bytes": if (!x.change) return "b:" + x.v.join(","); /* falls through */
      default:
        throw new ErreurPy("Un " + typeNom(x) + " ne peut pas servir de clé de "
          + "dictionnaire ni d'élément d'ensemble, parce qu'il peut changer. "
          + "Un tuple, lui, convient.", l);
      case "none": return "none";
      case "tuple": return "t:(" + x.v.map((e) => empreinte(e, l)).join("\u0001") + ")";
      /* Un objet se range par son IDENTITÉ, comme en Python tant que sa
         classe ne dit pas autrement : deux élèves homonymes sont deux
         clés. Une classe et une fonction aussi. */
      case "objet": case "classe": case "fonction": return "o:" + x.id;
    }
  }

  function nombre(v, entier) { return entier ? Ent(v) : Flo(v); }
  function estNombre(x) { return x.t === "int" || x.t === "float" || x.t === "bool"; }
  function num(x) { return x.t === "bool" ? (x.v ? 1 : 0) : x.v; }

  /* ── JaziraCircuit : bytes et bytearray ──
     Une carte échange des octets : I²C, SPI, série, réseau. La valeur est
     une liste de nombres de 0 à 255 ; « change » distingue bytearray. */
  const Oct = (v, change) => ({ t: "bytes", v: Array.from(v, (x) => x & 255), change: !!change });
  const texteLatin = (v) => { let s = ""; for (const x of v) s += String.fromCharCode(x); return s; };
  const deLatin = (s, change) => Oct([...s].map((c) => c.charCodeAt(0)), change);
  function utf8Octets(s) {
    const out = [];
    for (const c of s) {
      const u = c.codePointAt(0);
      if (u < 128) out.push(u);
      else if (u < 2048) out.push(192 | u >> 6, 128 | u & 63);
      else if (u < 65536) out.push(224 | u >> 12, 128 | u >> 6 & 63, 128 | u & 63);
      else out.push(240 | u >> 18, 128 | u >> 12 & 63, 128 | u >> 6 & 63, 128 | u & 63);
    }
    return out;
  }
  function octetsUtf8(v, l) {
    const faux = () => { throw new ErreurPy("Ces octets ne forment pas un texte UTF-8.", l, "UnicodeError"); };
    let s = "";
    for (let i = 0; i < v.length;) {
      const a = v[i++], n = a < 128 ? 0 : a >= 194 && a < 224 ? 1 : a >= 224 && a < 240 ? 2 : a >= 240 && a < 245 ? 3 : -1;
      if (n < 0 || i + n > v.length) faux();
      let u = n ? a & (63 >> n) : a;
      for (let k = 0; k < n; k++) { const b = v[i++]; if ((b & 192) !== 128) faux(); u = u << 6 | b & 63; }
      if (n === 2 && (u < 2048 || u >= 55296 && u < 57344) || n === 3 && (u < 65536 || u > 1114111)) faux();
      s += String.fromCodePoint(u);
    }
    return s;
  }
  function ecrireOctets(x) {
    const s = texteLatin(x.v), g = s.includes("'") && !s.includes('"') ? '"' : "'";
    const corps = s.replace(/[^]/g, (c) => c === "\\" ? "\\\\" : c === g ? "\\" + c : c === "\n" ? "\\n" : c === "\r" ? "\\r"
      : c === "\t" ? "\\t" : c < " " || c > "~" ? "\\x" + c.charCodeAt(0).toString(16).padStart(2, "0") : c);
    return x.change ? "bytearray(b" + g + corps + g + ")" : "b" + g + corps + g;
  }
  function vrai(x) {
    if (x.t === "none") return false;
    if (x.t === "bool") return x.v;
    if (x.t === "int" || x.t === "float") return x.v !== 0;
    if (x.t === "complex") return x.re !== 0 || x.im !== 0;
    if (x.t === "str") return x.v.length > 0;
    if (x.t === "list" || x.t === "tuple" || x.t === "bytes") return x.v.length > 0;
    if (x.t === "set" || x.t === "dict") return x.m.size > 0;
    if (x.t === "module") return true;
    if (x.t === "ndarray") {
      if (x.v.length > 1) {
        throw new ErreurPy("Un tableau de plusieurs valeurs n'est ni vrai ni faux : on écrit "
          + "any(t) (au moins une) ou all(t) (toutes).", 0, "ValueError");
      }
      return x.v.length === 1 && x.v[0] !== 0 && !!x.v[0];
    }
    if (x.t === "objet") {
      const b = speciale(x, "__bool__", []);
      if (b !== undefined) return vrai(b);
      const n = speciale(x, "__len__", []);
      if (n !== undefined) return num(n) !== 0;
    }
    return true;
  }

  /* L'écriture d'un flottant, à la manière de Python : « 2.0 » garde son
     « .0 », et 0.1 + 0.2 écrit bien 0.30000000000000004 — ce n'est pas un
     défaut à cacher, c'est la leçon sur les flottants. */
  function ecrireFlottant(v) {
    if (!isFinite(v)) return v > 0 ? "inf" : (v < 0 ? "-inf" : "nan");
    if (Number.isInteger(v) && Math.abs(v) < 1e16) return v.toFixed(1);
    let s = String(v);
    if (s.indexOf("e") >= 0) return s;
    return s;
  }
  function ecrireTab(a) {
    const v = (k) => (a.bool ? (a.v[k] ? "True" : "False") : ecrireFlottant(a.v[k]));
    const suf = a.bool ? ", dtype=bool" : "";
    if (a.forme.length === 1) {
      return "array([" + a.v.map((x, k) => v(k)).join(", ") + "]" + suf + ")";
    }
    const [r, c] = a.forme, lignes = [];
    for (let i = 0; i < r; i++) {
      const cases = [];
      for (let j = 0; j < c; j++) cases.push(v(i * c + j));
      lignes.push("[" + cases.join(", ") + "]");
    }
    return "array([" + lignes.join(",\n       ") + "]" + suf + ")";
  }
  function ecrire(x) {
    switch (x.t) {
      case "none": return "None";
      case "bool": return x.v ? "True" : "False";
      case "int": return String(x.v);
      case "float": return ecrireFlottant(x.v);
      case "complex": return ecrireComplexe(x);
      case "str": return x.v;
      case "bytes": return ecrireOctets(x);
      case "module": return "<module '" + x.nom + "'>";
      case "ndarray": return ecrireTab(x);
      case "list": return "[" + x.v.map(repr).join(", ") + "]";
      /* « (1,) » : la virgule solitaire du tuple à un élément. Sans
         elle, on lirait « (1) », qui est un nombre entre parenthèses —
         et c'est bien pour cela que Python l'écrit ainsi. */
      case "tuple": return x.v.length === 1
        ? "(" + repr(x.v[0]) + ",)"
        : "(" + x.v.map(repr).join(", ") + ")";
      case "set": return x.m.size === 0 ? "set()"
        : "{" + ordreEns(x).map(repr).join(", ") + "}";
      case "dict": return "{" + [...x.m.values()]
        .map((e) => repr(e.cle) + ": " + repr(e.val)).join(", ") + "}";
      case "fonction": return "<function " + x.nom + ">";
      /* « print(e) » dans un « except … as e » écrit le MESSAGE, pas la
         classe : c'est ce que fait Python, et c'est ce qu'on veut
         afficher à l'utilisateur. */
      case "exception": return x.v;
      case "fichier": return "<fichier " + x.nom + " mode '" + x.mode + "'>";
      /* print(objet) appelle __str__ ; à défaut __repr__ ; à défaut
         l'écriture de Python, adresse comprise. Une exception qu'on a
         dérivée soi-même s'écrit par son message, comme les autres. */
      case "objet": {
        const s = speciale(x, "__str__", []);
        if (s !== undefined) return ecrire(s);
        if (x.classe.exception) {
          const a = x.argsExc || [];
          return a.length === 0 ? "" : a.length === 1 ? ecrire(a[0]) : ecrire(Tup(a));
        }
        return repr(x);
      }
      case "classe": return "<class '__main__." + x.nom + "'>";
      case "generateur": return (x.iterateur ? "<" + x.nom + " object" : "<generator object " + x.nom) + " at 0x"
        + (0x104a2c000 + (x.id || 0) * 0x40).toString(16) + ">";
      case "native": return NOMS_TYPES[x.nom] || x.estType || /(Error|Exception)$/.test(x.nom)
        ? "<class '" + x.nom + "'>" : "<built-in function " + x.nom + ">";
      case "lie": return "<bound method " + (x.f.qualnom || x.f.nom) + " of " + repr(x.soi) + ">";
      case "propriete": return "<property object>";
      case "module": return "<module '" + x.nom + "'>";
      default: return String(x.v);
    }
  }
  /* (1+2j), 2j, (3-0.5j) : l'écriture de Python. Une partie entière
     s'écrit sans « .0 ». */
  function ecrireComplexe(z) {
    const f = (v) => (Object.is(v, -0) ? "-0"
      : Number.isInteger(v) && Math.abs(v) < 1e16 ? String(v) : ecrireFlottant(v));
    if (z.re === 0 && !Object.is(z.re, -0)) return f(z.im) + "j";
    const signe = z.im < 0 || Object.is(z.im, -0) ? "-" : "+";
    return "(" + f(z.re) + signe + f(Math.abs(z.im)) + "j)";
  }
  function repr(x) {
    if (x.t === "str") {
      /* La guillemet que choisit Python : l'apostrophe, sauf si le
         texte en contient une et pas de guillemet double. */
      const g = x.v.indexOf("'") >= 0 && x.v.indexOf('"') < 0 ? '"' : "'";
      return g + x.v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/\t/g, "\\t")
        .split(g).join(g === "'" ? "\\'" : g) + g;
    }
    if (x.t === "objet") {
      const r = speciale(x, "__repr__", []);
      if (r !== undefined) return ecrire(r);
      if (x.classe.exception) {
        return x.classe.nom + "(" + (x.argsExc || []).map(repr).join(", ") + ")";
      }
      return "<__main__." + x.classe.nom + " object at 0x" + (0x7f3a2c000000 + x.id * 48).toString(16) + ">";
    }
    return ecrire(x);
  }
  const NOMS_TYPES = { bytes: 1, bytearray: 1, int: 1, float: 1, str: 1, bool: 1, list: 1, tuple: 1, set: 1, dict: 1, object: 1 };

  function typeNom(x) {
    if (x.t === "objet") return x.classe.nom;
    if (x.t === "bytes") return x.change ? "bytearray" : "bytes";
    return { int: "int", float: "float", str: "str", bool: "bool",
             none: "NoneType", list: "list", tuple: "tuple", set: "set",
             dict: "dict", fonction: "function", fichier: "TextIOWrapper",
             exception: "Exception", classe: "type", lie: "method",
             native: "builtin_function_or_method", natif: "builtin_function_or_method",
             module: "module", ndarray: "ndarray", complex: "complex",
             generateur: x.iterateur ? x.nom : "generator" }[x.t] || x.t;
  }

  /* ── 4. L'évaluateur ──────────────────────────────────────────────
     Les ruptures de flux — return, break, continue — voyagent comme des
     exceptions JavaScript : c'est la façon la plus simple de traverser
     des blocs imbriqués sans porter un drapeau à chaque niveau. */
  function Retour(v) { this.v = v; }
  function Casser() {}
  function Suivant() {}

  function executer(src, options) {
    const o = options || {};
    const sorties = [];
    const entrees = (o.entree || []).slice();
    let lignesLues = 0;
    const PLAFOND = o.plafond || 2000000;
    let pas = 0;

    /* Ce qu'un « print(..., end="") » a laissé en suspens : il sera
       collé au début du prochain affichage, et versé tel quel à la fin
       du programme s'il ne vient rien d'autre. */
    let enAttente = "";
    /* La sortie BRUTE, telle qu'un terminal la reçoit : l'invite d'un
       input() n'y est pas suivie d'un saut de ligne — c'est la frappe de
       l'utilisateur, puis Entrée, qui en met un. La console de l'atelier
       s'en sert pour intercaler les saisies à leur place. */
    let brut = "";
    const ATTENTE = { attente: true };
    /* JaziraCircuit : l'état du mode pas à pas. */
    const ATTENDRE = { attendre: true };
    let vidange = 0, courant = null, attenteSur = null, depuisEtape = 0;

    function ecrireSortie(s) {
      if (o.pas) { if (o.sortie) o.sortie(s); return; }   /* JaziraCircuit : rien n'est gardé. */
      sorties.push(s);
      if (o.sortie) o.sortie(s);
      if (sorties.length > 20000) {
        throw new ErreurPy("Le programme écrit sans s'arrêter (plus de 20 000 lignes).", 0);
      }
    }
    function compter(l) {
      if (o.pas) {
        if (++depuisEtape > 500000) {
          throw new ErreurPy("Boucle trop longue sans pause. Ajoute un sleep() dans la boucle "
            + "ou vérifie sa condition.", l);
        }
        return;
      }
      if (++pas > PLAFOND) {
        throw new ErreurPy("Le programme ne s'arrête pas : plus de deux millions "
          + "d'opérations. Une boucle tourne sans fin ?", l);
      }
    }

    const global = Object.create(null);

    /* Le disque du programme : un dictionnaire { nom: contenu }. Il naît
       vide à chaque exécution, et un programme qui veut relire un
       fichier commence donc par l'écrire — ce que font les exercices. Les
       fichiers fournis par l'appelant (options.fichiers) sont là dès le
       départ, pour le jour où l'outil en proposera. */
    /* Dans le studio, o.disque est la mémoire de la carte : les fichiers
       y restent d'une exécution à l'autre. o.octets donne les octets
       d'un fichier pour les modes 'rb', 'wb' et 'ab'. */
    const disque = o.disque || Object.assign(Object.create(null), o.fichiers || {});
    const octetsDe = (nom) => {
      if (o.octets) return Array.from(o.octets.lire(nom) || "", (c) => c.charCodeAt(0));
      return utf8Octets(disque[nom] || "");
    };
    /* Une erreur du disque (dossier absent, mémoire pleine) devient une
       OSError à la bonne ligne. */
    const surDisque = (l, f) => {
      try { return f(); } catch (e) {
        if (e && (e.estPy || e.stop)) throw e;
        throw new ErreurPy(String((e && e.message) || e), l, "OSError");
      }
    };
    const poserOctets = (nom, liste) => {
      if (o.octets) o.octets.poser(nom, liste.map((x) => String.fromCharCode(x)).join(""));
      else disque[nom] = texteLatin(liste);
    };

    const exc = (classe, args) => ({ t: "exception", classe,
      v: args && args.length ? ecrire(args[0]) : classe });

    function chercher(env, nom) {
      let e = env;
      while (e) {
        if (nom in e.vars) return e.vars[nom];
        e = e.parent;
      }
      return undefined;
    }
    /* Python affecte dans la portée COURANTE, sauf si la fonction a dit
       « global x » (alors c'est la variable du programme) ou
       « nonlocal x » (celle de la fonction qui l'entoure). */
    function poser(env, nom, val) {
      let vars = env.vars;
      if (env.globales && env.globales.has(nom)) {
        /* JaziraCircuit : « global » vise les variables du fichier où la
           fonction est écrite, pas celles du programme principal. */
        let e = env;
        while (e.parent) e = e.parent;
        vars = e.vars;
      }
      else if (env.nonlocales && env.nonlocales.has(nom)) {
        let e = env.parent;
        while (e && (e.estClasse || !(nom in e.vars))) e = e.parent;
        if (e && e.vars !== global) vars = e.vars;
      }
      const ancien = avecDel ? vars[nom] : undefined;
      vars[nom] = val;
      if (ancien && ancien !== val) ramasser([ancien], []);
    }

    /* ── Le destructeur, __del__ ──────────────────────────────────────
       Python l'appelle quand plus RIEN ne désigne l'objet : « del c »
       sur sa seule variable, une variable qui reçoit autre chose, une
       fonction qui se termine sans le rendre, ou la fin du programme.
       Python le sait en comptant les références ; ici on cherche, au
       moment où une référence disparaît, si l'objet est encore
       joignable depuis les variables vivantes. Le tout ne coûte rien
       tant qu'aucune classe n'écrit __del__. */
    let avecDel = false;
    const pile = [];          /* les portées des fonctions en cours */
    const tenus = [];         /* l'objet qu'on construit, celui dont une méthode tourne */
    function joignables(extras) {
      const vus = new Set();
      const voir = (v) => {
        if (!v || typeof v !== "object" || vus.has(v)) return;
        vus.add(v);
        if (v.t === "objet") { for (const k in v.attrs) voir(v.attrs[k]); }
        else if (v.t === "list" || v.t === "tuple") v.v.forEach(voir);
        else if (v.t === "set") for (const x of v.m.values()) voir(x);
        else if (v.t === "dict") for (const e of v.m.values()) { voir(e.cle); voir(e.val); }
        else if (v.t === "classe") { for (const k in v.attrs) voir(v.attrs[k]); }
        else if (v.t === "lie" || v.t === "super") voir(v.soi);
      };
      const portees = new Set();
      for (const p of pile) for (let e = p; e; e = e.parent) portees.add(e.vars);
      portees.add(global);
      for (const vars of portees) for (const k in vars) voir(vars[k]);
      tenus.forEach(voir);
      enTraitement.forEach((e) => voir(e.objet));
      extras.forEach(voir);
      return vus;
    }
    function ramasser(valeurs, extras) {
      if (!avecDel) return;
      const candidats = [], vus = new Set();
      /* L'objet d'abord, puis ce qu'il contient ; une liste se vide de
         la fin vers le début — l'ordre de CPython. */
      const cueillir = (v) => {
        if (!v || typeof v !== "object" || vus.has(v)) return;
        vus.add(v);
        if (v.t === "objet") {
          if (!v.finalise && dansClasse(v.classe, "__del__") !== undefined) candidats.push(v);
          for (const k in v.attrs) cueillir(v.attrs[k]);
        } else if (v.t === "list" || v.t === "tuple") {
          for (let k = v.v.length - 1; k >= 0; k--) cueillir(v.v[k]);
        } else if (v.t === "set") for (const x of v.m.values()) cueillir(x);
        else if (v.t === "dict") for (const e of v.m.values()) { cueillir(e.cle); cueillir(e.val); }
      };
      valeurs.forEach(cueillir);
      if (!candidats.length) return;
      const vivants = joignables(extras);
      for (const o of candidats) {
        if (vivants.has(o) || o.finalise) continue;
        o.finalise = true;
        /* Une erreur dans __del__ n'arrête pas le programme : Python
           l'ignore, et nous aussi. */
        try { speciale(o, "__del__", []); }
        catch (e) { if (!e || !e.estPy) throw e; }
      }
    }

    /* ── Les classes ──────────────────────────────────────────────────
       Une classe : { t: "classe", nom, bases, attrs, mro }. Un objet :
       { t: "objet", classe, attrs }. Chercher un attribut sur un objet,
       c'est regarder l'objet, puis chaque classe de son MRO — l'ordre de
       résolution des méthodes, celui que Python calcule (C3) et qu'il
       affiche dans « Classe.__mro__ ». Pour un héritage simple, c'est la
       chaîne des parents ; pour un héritage multiple, c'est ce qui fait
       qu'une méthode commune n'est trouvée qu'une fois. */
    let compteurId = 0;
    function lineariser(c, l) {
      const suites = c.bases.map((b) => b.mro.slice()).concat([c.bases.slice()]);
      const out = [c];
      for (;;) {
        const pleines = suites.filter((s) => s.length);
        if (!pleines.length) return out;
        let tete = null;
        for (const s of pleines) {
          if (!pleines.some((t) => t.indexOf(s[0]) > 0)) { tete = s[0]; break; }
        }
        if (!tete) {
          throw new ErreurPy("L'ordre des classes parentes de « " + c.nom + " » est "
            + "impossible à résoudre : une classe y passe avant son propre parent.", l,
            "TypeError");
        }
        out.push(tete);
        for (const s of pleines) if (s[0] === tete) s.shift();
      }
    }
    function dansClasse(classe, nom) {
      for (const c of classe.mro) if (nom in c.attrs) return c.attrs[nom];
      return undefined;
    }
    /* Ce qu'une méthode devient quand on la lit sur un objet : liée à
       lui, et c'est pour cela qu'on n'écrit pas « self » à l'appel. */
    function lier(v, soi) {
      if (v.t === "fonction") return { t: "lie", f: v, soi };
      if (v.t === "statique") return v.f;
      if (v.t === "methodeclasse") return { t: "lie", f: v.f, soi: soi.t === "objet" ? soi.classe : soi };
      return v;
    }
    const estObjetPy = (x) => x.t === "objet" || x.t === "classe" || x.t === "super"
      || x.t === "propriete" || x.t === "exception" || x.t === "module" || x.t === "ndarray";
    const natif = (nom, fn) => ({ t: "natif", nom, fn });
    /* La portée qu'une fonction emporte avec elle. Le corps d'une classe
       n'en est pas une : une méthode ne voit pas les attributs de classe
       par leur nom nu — elle passe par « self. » ou « NomClasse. ». */
    const portee = (env) => { let e = env; while (e.estClasse) e = e.parent; return e; };

    function introuvable(x, nom, l) {
      const quoi = x.t === "classe" ? "La classe « " + x.nom + " »" : "Un objet « " + typeNom(x) + " »";
      let aide = "";
      /* L'attribut privé lu depuis dehors : le cas que le cours montre. */
      const m = /^_([A-Za-z0-9]\w*)(__\w+)$/.exec(nom);
      const brut = m ? m[2] : nom;
      if (/^__/.test(brut) && !/__$/.test(brut) && x.t === "objet") {
        const nomPrive = "_" + x.classe.nom.replace(/^_+/, "") + brut;
        if (nomPrive in x.attrs || dansClasse(x.classe, nomPrive) !== undefined) {
          aide = " Un nom qui commence par deux soulignés est PRIVÉ : Python le "
            + "renomme « " + nomPrive + " » à l'intérieur de la classe, et il "
            + "n'existe pas sous son nom d'origine au dehors. On passe par une "
            + "méthode : un « getter ».";
        }
      }
      throw new ErreurPy(quoi + " n'a pas d'attribut « " + brut + " »." + aide, l,
        "AttributeError", (x.t === "classe" ? "type object '" + x.nom + "'"
          : "'" + typeNom(x) + "' object") + " has no attribute '" + brut + "'");
    }

    function attribut(x, nom, l) {
      if (x.t === "ndarray") return attributTab(x, nom, l);
      if (x.t === "complex" || estNombre(x)) {
        const z = enCpx(x);
        if (nom === "real") return x.t === "complex" ? Flo(z.re) : x;
        if (nom === "imag") return x.t === "complex" ? Flo(z.im) : nombre(0, x.t !== "float");
        if (nom === "conjugate") return natif("conjugate", () => (x.t === "complex" ? Cpx(z.re, -z.im) : x));
      }
      if (x.t === "module") {
        if (nom === "__name__") return Str(x.nom);
        if (nom in x.attrs) return x.attrs[nom];
        throw new ErreurPy("Le module « " + x.nom + " » n'a pas d'attribut « " + nom + " ».",
          l, "AttributeError");
      }
      if (x.t === "objet") {
        if (nom === "__class__") return x.classe;
        if (nom === "__dict__") {
          const m = new Map();
          for (const k in x.attrs) m.set(empreinte(Str(k), l), { cle: Str(k), val: x.attrs[k] });
          return Dic(m);
        }
        if (nom === "args" && x.classe.exception) return Tup((x.argsExc || []).slice());
        const c = dansClasse(x.classe, nom);
        /* Une propriété passe AVANT l'attribut de l'objet : c'est elle
           qui garde « self.age » derrière son contrôle. */
        if (c !== undefined && c.t === "propriete") {
          if (!c.fget) throw new ErreurPy("La propriété « " + nom + " » ne se lit pas.", l, "AttributeError");
          return appeler(c.fget, [x], {}, l);
        }
        if (nom in x.attrs) return x.attrs[nom];
        if (c !== undefined) return lier(c, x);
        const ga = dansClasse(x.classe, "__getattr__");
        if (ga !== undefined) return appeler(lier(ga, x), [Str(nom)], {}, l);
        return introuvable(x, nom, l);
      }
      if (x.t === "classe") {
        if (nom === "__name__") return Str(x.nom);
        if (nom === "__mro__") return Tup(x.mro.slice());
        if (nom === "__bases__") return Tup(x.bases.slice());
        const c = dansClasse(x, nom);
        if (c === undefined) return introuvable(x, nom, l);
        if (c.t === "statique") return c.f;
        if (c.t === "methodeclasse") return { t: "lie", f: c.f, soi: x };
        return c;
      }
      /* super() : la suite du MRO, APRÈS la classe où la méthode est
         écrite — pas après la classe de l'objet. C'est ce qui permet à
         chaque niveau d'appeler le sien. */
      if (x.t === "super") {
        const mro = (x.soi.t === "objet" ? x.soi.classe : x.soi).mro;
        for (let k = mro.indexOf(x.classe) + 1; k < mro.length; k++) {
          if (nom in mro[k].attrs) {
            const v = mro[k].attrs[nom];
            if (v.t === "propriete") return appeler(v.fget, [x.soi], {}, l);
            return lier(v, x.soi);
          }
        }
        /* Rien plus haut : c'est la classe « object » de Python, ou une
           exception de base. Son __init__ range les arguments d'une
           exception, et ne fait rien pour le reste. */
        if (nom === "__init__") {
          const exc = mro.some((c) => c.exception);
          return natif("__init__", (args, nommes, l2) => {
            if (exc) x.soi.argsExc = args.slice();
            else if (args.length) throw new ErreurPy("object.__init__() ne prend pas "
              + "d'argument : la classe mère n'a pas de __init__ à qui les passer.", l2, "TypeError");
            return Nul;
          });
        }
        if (nom === "__str__" || nom === "__repr__") {
          return natif(nom, () => Str(nom === "__str__" ? ecrireBase(x.soi) : reprBase(x.soi)));
        }
        throw new ErreurPy("super() : aucune classe parente n'a d'attribut « " + nom + " ».", l,
          "AttributeError");
      }
      /* « @age.setter » : la propriété fabrique sa jumelle, qui sait
         aussi écrire. */
      if (x.t === "propriete") {
        if (nom === "setter") return natif("setter", (a) => ({ t: "propriete", fget: x.fget, fset: a[0] }));
        if (nom === "getter") return natif("getter", (a) => ({ t: "propriete", fget: a[0], fset: x.fset }));
        if (nom === "deleter") return natif("deleter", () => x);
        return introuvable(x, nom, l);
      }
      if (x.t === "exception" && nom === "args") return Tup([Str(x.v)]);
      if (x.t === "exception" && nom === "__class__") return { t: "native", nom: x.classe, estType: true };
      if ((x.t === "native" || x.t === "natif") && nom === "__name__") return Str(x.nom);
      return introuvable(x, nom, l);
    }
    /* L'écriture d'un objet sans son __str__ : ce que rend super().__str__(). */
    function ecrireBase(o) {
      if (o.classe.exception) {
        const a = o.argsExc || [];
        return a.length === 0 ? "" : a.length === 1 ? ecrire(a[0]) : ecrire(Tup(a));
      }
      return reprBase(o);
    }
    function reprBase(o) {
      return "<__main__." + o.classe.nom + " object at 0x" + (0x7f3a2c000000 + o.id * 48).toString(16) + ">";
    }

    function poserAttribut(x, nom, val, l) {
      if (x.t === "module") { x.attrs[nom] = val; return; } // JaziraCircuit : ntptime.host = …
      if (x.t === "objet") {
        const c = dansClasse(x.classe, nom);
        if (c !== undefined && c.t === "propriete") {
          if (!c.fset) {
            throw new ErreurPy("La propriété « " + nom + " » de « " + x.classe.nom + " » se "
              + "lit mais ne s'écrit pas : elle n'a pas de setter.", l, "AttributeError");
          }
          appeler(c.fset, [x, val], {}, l);
          return;
        }
        x.attrs[nom] = val;
        return;
      }
      if (x.t === "classe") { x.attrs[nom] = val; return; }
      throw new ErreurPy("On n'ajoute pas d'attribut à un " + typeNom(x) + " : seuls les "
        + "objets de vos propres classes en reçoivent.", l, "AttributeError");
    }

    /* Appeler quoi que ce soit : une fonction, une méthode liée, une
       classe (c'est construire un objet), une native. Un seul chemin,
       pour que tout ce qui s'appelle s'appelle de la même façon. */
    function appeler(f, args, nommes, l, nomVu) {
      switch (f.t) {
        case "native": return NATIVES[f.nom](args, l, nommes);
        case "natif": return f.fn(args, nommes, l);
        case "methode": return methode(f.cible, f.nom, args, l, nommes);
        case "fonction": return appelerFonction(f, args, nommes, l);
        case "lie": {
          tenus.push(f.soi);
          try { return appeler(f.f, [f.soi].concat(args), nommes, l); }
          finally { tenus.pop(); }
        }
        case "classe": return instancier(f, args, nommes, l);
      }
      throw new ErreurPy("« " + (nomVu || repr(f)) + " » n'est pas une fonction : un "
        + typeNom(f) + " ne s'appelle pas.", l, "TypeError");
    }

    function appelerFonction(f, args, nommes, l) {
      const local = preparerLocal(f, args, nommes, l);
      if (f.asynchrone) return coroutine(f, local);
      /* Une fonction qui contient « yield » ne s'exécute pas à l'appel :
         elle rend un générateur, qui avancera d'un yield à l'autre. */
      if (f.estGen) {
        return { t: "generateur", nom: f.nom, it: genBloc(f.corps, local), local, fini: false, id: ++compteurId };
      }
      let resultat = Nul;
      const jeton = o.appel ? o.appel(f.nom, l) : null; /* JaziraCircuit : durée des fonctions. */
      pile.push(local);
      try {
        for (const st of f.corps) executerInstruction(st, local);
      } catch (e) {
        if (!(e instanceof Retour)) throw e;
        resultat = e.v;
      } finally {
        pile.pop();
        if (o.retour) o.retour(jeton);
      }
      /* Les locales meurent avec la fonction — sauf ce qu'elle rend. */
      if (avecDel) ramasser(Object.keys(local.vars).map((k) => local.vars[k]), [resultat]);
      return resultat;
    }
    /* JaziraCircuit : appeler une fonction « async » rend une coroutine. Son
       corps avance pas à pas, et rend la main à l'ordonnanceur sur await. */
    function coroutine(f, local) {
      const corps = function* () {
        pile.push(local);
        try { for (const st of f.corps) yield* etape(st, local); }
        catch (e) { if (!(e instanceof Retour)) throw e; return e.v; }
        finally { pile.pop(); }
        return Nul;
      };
      return { t: "generateur", coroutine: true, nom: f.nom, it: corps(), fini: false, id: ++compteurId };
    }
    /* JaziraCircuit : le même appel, pas à pas. */
    function* appelerFonctionPas(f, args, nommes, l) {
      const local = preparerLocal(f, args, nommes, l);
      if (f.asynchrone) return coroutine(f, local);
      /* Une fonction qui contient « yield » ne s'exécute pas à l'appel :
         elle rend un générateur, qui avancera d'un yield à l'autre. */
      if (f.estGen) {
        return { t: "generateur", nom: f.nom, it: genBloc(f.corps, local), local, fini: false, id: ++compteurId };
      }
      let resultat = Nul;
      const jeton = o.appel ? o.appel(f.nom, l) : null; /* JaziraCircuit : durée des fonctions. */
      pile.push(local);
      try {
        for (const st of f.corps) yield* etape(st, local);
      } catch (e) {
        if (!(e instanceof Retour)) throw e;
        resultat = e.v;
      } finally {
        pile.pop();
        if (o.retour) o.retour(jeton);
      }
      if (avecDel) ramasser(Object.keys(local.vars).map((k) => local.vars[k]), [resultat]);
      return resultat;
    }

    function preparerLocal(f, args, nommes, l) {
      const local = { vars: Object.create(null), parent: f.env };
      const positionnels = f.params.filter((p) => !p.reste && !p.kw);
      const aReste = f.params.some((p) => p.reste);
      const pKw = f.params.find((p) => p.kw);
      if (args.length > positionnels.length && !aReste) {
        throw new ErreurPy(f.nom + "() reçoit " + args.length + " argument(s) pour "
          + positionnels.length + " paramètre(s)"
          + (f.classe && positionnels.length && args.length === positionnels.length + 1
            ? ", une méthode reçoit « self » en premier : l'a-t-on oublié dans sa définition ?"
            : ".") , l, "TypeError");
      }
      const restants = Object.assign(Object.create(null), nommes);
      let k = 0;
      f.params.forEach((p, rang) => {
        /* « *args » ramasse tout ce qui reste, dans un TUPLE — comme
           en Python, et c'est pour cela que « total(*args) » peut
           faire sum(args). */
        if (p.reste) { local.vars[p.nom] = Tup(args.slice(k)); k = args.length; return; }
        if (p.kw) return;
        if (k < args.length) {
          if (p.nom in restants) {
            throw new ErreurPy(f.nom + "() reçoit deux valeurs pour « " + p.nom + " ».", l,
              "TypeError");
          }
          local.vars[p.nom] = args[k++];
        } else if (p.nom in restants) {
          local.vars[p.nom] = restants[p.nom];
          delete restants[p.nom];
        } else if (f.defauts[rang] !== undefined) local.vars[p.nom] = f.defauts[rang];
        else throw new ErreurPy(f.nom + "() : il manque l'argument « " + p.nom + " ».",
          l, "TypeError");
      });
      const enTrop = Object.keys(restants);
      if (pKw) {
        const m = new Map();
        for (const c of enTrop) m.set(empreinte(Str(c), l), { cle: Str(c), val: restants[c] });
        local.vars[pKw.nom] = Dic(m);
      } else if (enTrop.length) {
        throw new ErreurPy(f.nom + "() n'a pas de paramètre « " + enTrop[0] + " ».", l,
          "TypeError");
      }
      /* Ce dont super() a besoin : la classe où la méthode est écrite,
         et l'objet qu'elle a reçu. Des noms qu'aucun programme ne peut
         écrire, puisqu'ils commencent par une espace. */
      if (f.classe) { local.vars[" classe"] = f.classe; if (args.length) local.vars[" soi"] = args[0]; }
      return local;
    }

    function instancier(classe, args, nommes, l) {
      const obj = { t: "objet", classe, attrs: Object.create(null), id: ++compteurId };
      /* Une exception garde ses arguments d'office, avant même son
         __init__ — c'est ce que fait BaseException en Python. */
      if (classe.exception) obj.argsExc = args.slice();
      const init = dansClasse(classe, "__init__");
      if (init !== undefined) {
        const r = appeler(lier(init, obj), args, nommes, l);
        if (r.t !== "none") {
          throw new ErreurPy("__init__() doit rendre None : il prépare l'objet, il ne "
            + "le renvoie pas.", l, "TypeError");
        }
      } else if (!classe.exception && (args.length || Object.keys(nommes).length)) {
        throw new ErreurPy(classe.nom + "() ne prend pas d'argument : la classe n'a pas de "
          + "méthode __init__ pour les recevoir.", l, "TypeError");
      }
      return obj;
    }

    function creerClasse(n, env) {
      const classe = { t: "classe", nom: n.nom, bases: [], attrs: Object.create(null),
                       id: ++compteurId, exception: null };
      for (const b of n.bases.map((e) => evaluer(e, env))) {
        if (b.t === "classe") { classe.bases.push(b); if (!classe.exception) classe.exception = b.exception; }
        else if (b.t === "native" && FAMILLES[b.nom]) { if (!classe.exception) classe.exception = b.nom; }
        else if (b.t === "native" && b.nom === "object") { /* la racine de tout */ }
        else {
          throw new ErreurPy("La classe « " + n.nom + " » ne peut hériter que d'une autre "
            + "classe du programme, ou d'une exception ; pas d'un " + typeNom(b) + ".",
            n.l, "TypeError");
        }
      }
      classe.mro = lineariser(classe, n.l);
      const corpsEnv = { vars: classe.attrs, parent: env, estClasse: true };
      for (const st of n.corps) executerInstruction(st, corpsEnv);
      if ("__del__" in classe.attrs) avecDel = true;
      /* Chaque méthode apprend dans quelle classe elle est écrite :
         c'est ce que super() lira. */
      for (const k in classe.attrs) {
        const v = classe.attrs[k];
        const marquer = (f) => { if (f && f.t === "fonction") { f.classe = classe; f.qualnom = n.nom + "." + f.nom; } };
        marquer(v);
        if (v.t === "statique" || v.t === "methodeclasse") marquer(v.f);
        if (v.t === "propriete") { marquer(v.fget); marquer(v.fset); }
      }
      return classe;
    }

    function decorer(val, n, env) {
      if (!n.decorateurs) return val;
      for (let k = n.decorateurs.length - 1; k >= 0; k--) {
        val = appeler(evaluer(n.decorateurs[k], env), [val], Object.create(null), n.l);
      }
      return val;
    }

    /* Les méthodes spéciales, appelées par le langage lui-même : « a + b »
       appelle a.__add__(b), « print(a) » appelle a.__str__(). */
    ACTIF = {
      speciale(x, nom, args) {
        const m = dansClasse(x.classe, nom);
        if (m === undefined) return undefined;
        return appeler(lier(m, x), args, Object.create(null), 0);
      },
    };

    /* Les fonctions natives. Chacune vérifie ses arguments et refuse par
       une phrase : « int('abc') » doit dire pourquoi, pas rendre NaN. */
    const NATIVES = {
      /* print() a deux réglages, et ils servent vraiment :
           sep — ce qui sépare les valeurs (une espace par défaut)
           end — ce qui termine la ligne (un saut de ligne)
         « end="" » colle les affichages les uns aux autres, et c'est
         l'écriture que les corrigés emploient pour aligner des nombres
         sur une seule ligne. Ici les sorties sont des LIGNES : un
         « end » sans saut de ligne continue donc la ligne précédente au
         lieu d'en ouvrir une. */
      print(args, l, nommes) {
        const sep = nommes && nommes.sep !== undefined ? ecrire(nommes.sep) : " ";
        const fin = nommes && nommes.end !== undefined ? ecrire(nommes.end) : "\n";
        const corps = args.map(ecrire).join(sep);
        const morceaux = (corps + fin).split("\n");
        /* La dernière tranche n'est pas terminée par un saut : elle
           reste « en attente », et le prochain print la complètera. */
        for (let k = 0; k < morceaux.length - 1; k++) {
          ecrireSortie(enAttente + morceaux[k]);
          enAttente = "";
        }
        enAttente += morceaux[morceaux.length - 1];
        if (!o.pas) brut += corps + fin;
        return Nul;
      },
      input(args, l) {
        /* JaziraCircuit : la saisie vient du moniteur série. Sans ligne
           reçue, l'instruction attend et sera rejouée. */
        if (o.pas) {
          if (args.length && attenteSur !== courant) ecrireSortie(ecrire(args[0]));
          const ligne = o.lireLigne ? o.lireLigne() : null;
          if (ligne === null) { attenteSur = courant; throw ATTENTE; }
          attenteSur = null;
          return Str(ligne);
        }
        if (args.length) { ecrireSortie(ecrire(args[0])); brut += ecrire(args[0]); }
        if (lignesLues >= entrees.length) {
          /* Plus de saisie : l'atelier demande la suivante et REJOUE le
             programme avec elle (options.attente) ; « Fin de saisie »
             ferme l'entrée, et input() lève EOFError comme sous Ctrl+D. */
          if (o.finEntree) throw new ErreurPy("EOF when reading a line", l, "EOFError");
          if (o.attente) throw ATTENTE;
          throw new ErreurPy("Le programme demande une saisie, et il n'y en a plus.", l, "EOFError");
        }
        return Str(String(entrees[lignesLues++]));
      },
      len(args, l) {
        const x = args[0];
        if (x.t === "objet") {
          const n = speciale(x, "__len__", []);
          if (n !== undefined) return n;
        }
        if (x.t === "str") return Ent(x.v.length);
        if (x.t === "list" || x.t === "tuple" || x.t === "bytes") return Ent(x.v.length);
        if (x.t === "ndarray") return Ent(x.forme[0]);
        if (x.t === "set" || x.t === "dict") return Ent(x.m.size);
        throw new ErreurPy("len() veut une chaîne, une liste, un tuple, un ensemble "
          + "ou un dictionnaire, pas un " + typeNom(x) + ".", l, "TypeError");
      },
      /* int(texte, base) : la base sert en réseau, int("11000000", 2)
         donne 192. Sans elle, le texte se lit en base 10. Comme Python,
         le préfixe 0b, 0o ou 0x est accepté s'il va avec la base, et la
         base 0 le lit pour choisir la base. */
      int(args, l) {
        let x = args[0];
        if (x === undefined) return Ent(0);
        if (x.t === "bytes") x = Str(texteLatin(x.v));
        if (x.t === "str") {
          let base = 10;
          if (args.length > 1) {
            base = num(args[1]);
            if (base !== 0 && (base < 2 || base > 36)) {
              throw new ErreurPy("int() : la base doit valoir 0, ou aller de 2 à 36.", l,
                "ValueError");
            }
          }
          let t = x.v.trim().replace(/_/g, "").toLowerCase();
          let signe = 1;
          if (t[0] === "+" || t[0] === "-") { if (t[0] === "-") signe = -1; t = t.slice(1); }
          const pref = { b: 2, o: 8, x: 16 }[t[1]];
          if (t[0] === "0" && pref && (base === 0 || base === pref)) { base = pref; t = t.slice(2); }
          if (base === 0) base = 10;
          const chiffres = "0123456789abcdefghijklmnopqrstuvwxyz".slice(0, base);
          if (!t.length || [...t].some((c) => !chiffres.includes(c))) {
            throw new ErreurPy("int('" + x.v + "'" + (args.length > 1 ? ", " + base : "")
              + ") : ce texte n'est pas un entier"
              + (base !== 10 ? " en base " + base : "") + ".", l, "ValueError",
              "invalid literal for int() with base " + base + ": " + repr(x));
          }
          return Ent(signe * parseInt(t, base));
        }
        if (args.length > 1) {
          throw new ErreurPy("int() : la base ne sert que pour un texte.", l, "TypeError");
        }
        if (estNombre(x)) return Ent(num(x));
        throw new ErreurPy("int() ne sait pas convertir un " + typeNom(x) + ".", l);
      },
      /* complex(3, 4) ou complex("3+4j") */
      complex(args, l) {
        if (!args.length) return Cpx(0, 0);
        if (args[0].t === "str") {
          const t = args[0].v.replace(/\s/g, "").replace(/^\((.*)\)$/, "$1");
          const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)?(?:([+-]?(?:\d+\.?\d*|\.\d+)?(?:e[+-]?\d+)?)[jJ])?$/i.exec(t);
          if (!t || !m || (m[1] === undefined && m[2] === undefined && !/j$/i.test(t))) {
            throw new ErreurPy("complex() : « " + args[0].v + " » n'est pas un nombre complexe.", l, "ValueError");
          }
          const im = m[2] === undefined ? (/j$/i.test(t) ? 1 : 0)
            : (m[2] === "" || m[2] === "+" ? 1 : m[2] === "-" ? -1 : parseFloat(m[2]));
          return Cpx(m[1] === undefined ? 0 : parseFloat(m[1]), /j$/i.test(t) ? im : 0);
        }
        const a = args[0], b = args[1] || Ent(0);
        const ok = (x) => estNombre(x) || x.t === "complex";
        if (!ok(a) || !ok(b)) throw new ErreurPy("complex() veut des nombres.", l, "TypeError");
        const x = enCpx(a), y = enCpx(b);
        return Cpx(x.re - y.im, x.im + y.re);
      },
      float(args, l) {
        const x = args[0];
        if (x.t === "str") {
          const v = parseFloat(x.v.trim());
          if (!isFinite(v)) {
            throw new ErreurPy("float('" + x.v + "') : ce texte n'est pas un nombre.", l,
              "ValueError", "could not convert string to float: " + repr(x));
          }
          return Flo(v);
        }
        if (estNombre(x)) return Flo(num(x));
        throw new ErreurPy("float() ne sait pas convertir un " + typeNom(x) + ".", l);
      },
      str(args, l) {
        if (args.length > 1 && args[0].t === "bytes") return Str(octetsUtf8(args[0].v, l));
        return Str(args.length ? ecrire(args[0]) : "");
      },
      repr(args) { return Str(repr(args[0])); },
      bool(args) { return Bool(args.length ? vrai(args[0]) : false); },
      abs(args, l) {
        const x = args[0];
        if (x && x.t === "ndarray") return Tab(x.v.map(Math.abs), x.forme.slice());
        if (x && x.t === "complex") return Flo(Math.hypot(x.re, x.im));
        if (!estNombre(x)) throw new ErreurPy("abs() veut un nombre.", l);
        return x.t === "int" ? Ent(Math.abs(num(x))) : Flo(Math.abs(num(x)));
      },
      round(args, l) {
        const x = args[0];
        if (!estNombre(x)) throw new ErreurPy("round() veut un nombre.", l);
        const d = args.length > 1 ? num(args[1]) : 0;
        const val = num(x);
        /* Deux règles de Python, et la seconde m'a pris en défaut.

           1. Sur un demi EXACT, Python arrondit au PAIR : round(0.5) vaut 0,
              round(2.5) vaut 2. Pas « au supérieur ».
           2. Et « exact » veut dire exact EN BINAIRE. round(2.675, 2) rend
              2,67 et non 2,68, parce que 2,675 n'est pas représentable :
              le nombre réellement stocké est 2,674999999999999822…

           Mon premier code multipliait par 100 avant d'arrondir. Or
           2.675 × 100 vaut EXACTEMENT 267,5 en binaire — la multiplication
           fabriquait l'égalité que le nombre n'avait pas, et je rendais
           2,68. C'est le vrai Python qui me l'a dit, pas une relecture.

           La bonne méthode n'arrondit jamais deux fois : « toFixed » arrondit
           la valeur binaire réelle. Reste à reconnaître un VRAI demi, et
           c'est un aller-retour qui le prouve : si la valeur coupée à d+1
           décimales se termine par 5 et redonne exactement le nombre de
           départ, alors c'était un demi exact. */
        /* Un demi EXACT se reconnaît sur le développement décimal RÉEL du
           flottant, pas sur sa plus courte écriture. « toFixed(3) » rend
           "2.675" pour un nombre qui vaut 2,674999999999999822 : s'y fier
           ferait croire à une égalité. On lit donc vingt décimales — un
           double dyadique y tient — et on exige un 5 suivi de zéros. */
        const exact = val.toFixed(20);
        const pt = exact.indexOf(".");
        const apres = exact.slice(pt + 1);
        const reste = apres.slice(Math.max(0, d));
        const demiExact = reste[0] === "5" && /^5 ?0*$/.test(reste.replace(/ /g, ""));
        let v;
        if (demiExact) {
          const tronque = Number(exact.slice(0, pt + 1 + d).replace(/\.$/, ""));
          const pasDec = Math.pow(10, -d);
          const haut = tronque + (val >= 0 ? pasDec : -pasDec);
          const entierDe = (z) => Math.abs(Math.round(Number(z.toFixed(20)) * Math.pow(10, d)));
          v = entierDe(tronque) % 2 === 0 ? tronque : haut;
        } else {
          v = Number(val.toFixed(Math.min(20, Math.max(0, d))));
        }
        /* Avec un second argument, Python rend TOUJOURS un flottant —
           round(2.5, 0) écrit « 2.0 », pas « 2 ». */
        return args.length > 1 || x.t === "float" && d > 0 ? Flo(v) : Ent(v);
      },
      min(args, l, nommes) { return extremum(args, l, "min", nommes); },
      max(args, l, nommes) { return extremum(args, l, "max", nommes); },
      sum(args, l) {
        const x = args[0];
        if (!x) throw new ErreurPy("sum() veut une suite de nombres.", l);
        let s = 0, flottant = false;
        for (const e of elements(x, l)) {
          if (!estNombre(e)) throw new ErreurPy("sum() : la liste contient un "
            + typeNom(e) + ".", l);
          if (e.t === "float") flottant = true;
          s += num(e);
        }
        return flottant ? Flo(s) : Ent(s);
      },
      range(args, l) {
        const n = args.map((a) => {
          if (a.t !== "int" && a.t !== "bool") {
            throw new ErreurPy("range() veut des entiers.", l);
          }
          return num(a);
        });
        let d = 0, f = 0, p = 1;
        if (n.length === 1) f = n[0];
        else if (n.length === 2) { d = n[0]; f = n[1]; }
        else if (n.length >= 3) { d = n[0]; f = n[1]; p = n[2]; }
        if (p === 0) throw new ErreurPy("range() : le pas ne peut pas être nul.", l);
        const out = [];
        for (let k = d; p > 0 ? k < f : k > f; k += p) {
          out.push(Ent(k));
          if (out.length > 1000000) {
            throw new ErreurPy("range() produit plus d'un million de valeurs.", l);
          }
        }
        return Lst(out);
      },
      list(args, l) {
        const x = args[0];
        if (!x) return Lst([]);
        return Lst(elements(x, l).slice());
      },
      /* tuple(), set(), dict() : les trois convertisseurs. Ils prennent
         tout ce qui se parcourt — c'est ainsi qu'on « enlève les
         doublons d'une liste » en une ligne : list(set(ma_liste)). */
      tuple(args, l) {
        const x = args[0];
        if (!x) return Tup([]);
        return Tup(elements(x, l).slice());
      },
      set(args, l) {
        const x = args[0];
        if (!x) return Ens();
        if (x.t === "set") return ensCopie(x);
        const m = new Map();
        for (const e of elements(x, l)) m.set(empreinte(e, l), e);
        /* Depuis un dictionnaire, Python agrandit la table d'abord. */
        if (x.t === "dict") {
          const vals = [...m.values()];
          const cp = cpNeuve();
          if (vals.every((v) => hashEntier(v) !== null)) {
            if ((cp.fill + vals.length) * 5 >= cp.mask * 3) cpRetailler(cp, vals.length * 2);
            for (const v of vals) cpAjouter(cp, hashEntier(v), empreinte(v, l));
            return Ens(m, cp);
          }
          return Ens(m, null);
        }
        return Ens(m);
      },
      dict(args, l) {
        const x = args[0];
        if (!x) return Dic();
        if (x.t === "dict") {
          return Dic(new Map([...x.m].map(([k, e]) => [k, { cle: e.cle, val: e.val }])));
        }
        /* dict() depuis une liste de paires : dict([(1,'a'), (2,'b')]).
           C'est l'inverse de .items(), et le couple des deux sert tout
           le temps dès qu'on transforme un dictionnaire. */
        const m = new Map();
        for (const e of elements(x, l)) {
          if ((e.t !== "tuple" && e.t !== "list") || e.v.length !== 2) {
            throw new ErreurPy("dict() veut une suite de paires (clé, valeur) ; "
              + "ici j'ai trouvé " + repr(e) + ".", l, "ValueError");
          }
          m.set(empreinte(e.v[0], l), { cle: e.v[0], val: e.v[1] });
        }
        return Dic(m);
      },
      /* enumerate() rend des couples (rang, valeur). Sans lui, on écrit
         « for i in range(len(liste)) » puis « liste[i] » — ce qui marche
         et qui est l'écriture que tout le monde finit par abandonner. */
      /* Sur un générateur, enumerate, zip, map et filter restent
         paresseux, comme en Python : « enumerate(fibo()) » sur une suite
         sans fin se lit tant qu'on en demande. Sur une liste, ils rendent
         une liste, ce qui affiche la même chose une fois parcouru. */
      enumerate(args, l) {
        const x = args[0];
        const depart = args.length > 1 ? num(args[1]) : 0;
        if (x.t === "generateur") {
          return paresseux("enumerate", (function* () {
            let k = depart;
            for (const e of parcourirGen(x, l)) yield Tup([Ent(k++), e]);
          })());
        }
        return Lst(elements(x, l).map((e, k) => Tup([Ent(k + depart), e])));
      },
      /* zip() assemble deux suites en couples, et s'arrête sur la plus
         courte — c'est sa règle, et elle surprend quand on l'oublie. */
      zip(args, l) {
        if (args.length < 2) throw new ErreurPy("zip() veut au moins deux suites.", l);
        if (args.some((a) => a.t === "generateur")) {
          return paresseux("zip", (function* () {
            const its = args.map((a) => parcourir(a, l));
            for (;;) {
              const t = [];
              for (const it of its) { const r = it.next(); if (r.done) return; t.push(r.value); }
              yield Tup(t);
            }
          })());
        }
        const suites = args.map((a) => elements(a, l));
        const n = Math.min.apply(null, suites.map((s) => s.length));
        const out = [];
        for (let k = 0; k < n; k++) out.push(Tup(suites.map((s) => s[k])));
        return Lst(out);
      },
      sorted(args, l, nommes) {
        const x = args[0];
        if (!x) throw new ErreurPy("sorted() veut une suite à trier.", l);
        /* sorted() rend TOUJOURS une liste, même sur un ensemble ou un
           dictionnaire : c'est la façon d'obtenir un ordre là où il n'y
           en a pas. « sorted(mon_set) » est l'idiome. */
        return Lst(trierAvec(elements(x, l).slice(), nommes, l));
      },
      /* type(objet) rend sa classe : « type(e).__name__ » donne son nom. */
      /* type(x) rend le TYPE, pas son écriture : « type(5) == int »,
         « type(e).__name__ » et « type(x)(…) » doivent marcher. Jusqu'au
         20 déc. 2026, il rendait le texte « <class 'int'> » : l'affichage
         était juste, tout le reste faux. */
      type(args) {
        const x = args[0];
        if (x.t === "objet") return x.classe;
        if (x.t === "exception") return { t: "native", nom: x.classe, estType: true };
        return { t: "native", nom: typeNom(x), estType: true };
      },
      /* Les trois décorateurs du cours. Ce sont des fonctions ordinaires
         qui emballent la méthode : « @property » au-dessus de « def age »
         veut dire « age = property(age) ». */
      property(args) { return { t: "propriete", fget: args[0] || null, fset: args[1] || null }; },
      staticmethod(args) { return { t: "statique", f: args[0] }; },
      classmethod(args) { return { t: "methodeclasse", f: args[0] }; },
      object(args, l) {
        throw new ErreurPy("object() n'a pas d'usage ici : « class A(object) » s'écrit "
          + "aussi « class A », et c'est la même chose.", l, "TypeError");
      },
      hasattr(args, l) {
        try { attribut(args[0], ecrire(args[1]), l); return Bool(true); }
        catch (e) { if (e && e.estPy && e.classe === "AttributeError") return Bool(false); throw e; }
      },
      getattr(args, l) {
        try { return attribut(args[0], ecrire(args[1]), l); }
        catch (e) {
          if (args.length > 2 && e && e.estPy && e.classe === "AttributeError") return args[2];
          throw e;
        }
      },
      setattr(args, l) { poserAttribut(args[0], ecrire(args[1]), args[2], l); return Nul; },
      issubclass(args, l) {
        const [a, b] = args;
        if (a.t !== "classe") throw new ErreurPy("issubclass() veut une classe.", l, "TypeError");
        const bs = b.t === "tuple" ? b.v : [b];
        return Bool(bs.some((c) => c.t === "classe" ? a.mro.indexOf(c) >= 0
          : c.t === "native" && (c.nom === "object" || (a.exception && familleDe(a).indexOf(c.nom) >= 0))));
      },
      callable(args) { return Bool(["fonction", "lie", "classe", "native", "natif", "methode"].indexOf(args[0].t) >= 0); },
      id(args) { return Ent(args[0].id || 0); },
      any(args, l) { return Bool(elements(args[0], l).some(vrai)); },
      all(args, l) { return Bool(elements(args[0], l).every(vrai)); },
      reversed(args, l) { return Lst(elements(args[0], l).slice().reverse()); },
      /* next() et iter() : la valeur suivante d'un générateur, ou d'un
         parcours ouvert sur une liste, un texte, un dictionnaire… */
      iter(args, l) {
        const x = args[0];
        if (x.t === "generateur") return x;
        const el = elements(x, l);
        const nomIt = { list: "list_iterator", tuple: "tuple_iterator", str: "str_ascii_iterator",
          set: "set_iterator", dict: "dict_keyiterator" }[x.t] || "iterator";
        return { t: "generateur", nom: nomIt, iterateur: true, it: el[Symbol.iterator](), fini: false, id: ++compteurId };
      },
      next(args, l) {
        const g = args[0];
        if (!g || g.t !== "generateur") {
          throw new ErreurPy("next() veut un générateur ou un itérateur (iter(liste)), pas un "
            + (g ? typeNom(g) : "rien") + ".", l, "TypeError",
            "'" + (g ? typeNom(g) : "NoneType") + "' object is not an iterator");
        }
        const v = avancer(g, undefined, l);
        if (v !== null) return v;
        if (args.length > 1) return args[1];
        throw new ErreurPy("next() : le générateur est épuisé, il n'a plus de valeur à donner.",
          l, "StopIteration", "");
      },
      map(args, l) {
        if (args.slice(1).some((a) => a.t === "generateur")) {
          return paresseux("map", (function* () {
            const its = args.slice(1).map((a) => parcourir(a, l));
            for (;;) {
              const t = [];
              for (const it of its) { const r = it.next(); if (r.done) return; t.push(r.value); }
              yield appeler(args[0], t, Object.create(null), l);
            }
          })());
        }
        const suites = args.slice(1).map((a) => elements(a, l));
        const n = Math.min.apply(null, suites.map((s) => s.length));
        const out = [];
        for (let k = 0; k < n; k++) out.push(appeler(args[0], suites.map((s) => s[k]), Object.create(null), l));
        return Lst(out);
      },
      filter(args, l) {
        if (args[1] && args[1].t === "generateur") {
          return paresseux("filter", (function* () {
            for (const x of parcourirGen(args[1], l)) {
              if (vrai(args[0].t === "none" ? x : appeler(args[0], [x], Object.create(null), l))) yield x;
            }
          })());
        }
        return Lst(elements(args[1], l).filter((x) => vrai(args[0].t === "none" ? x
          : appeler(args[0], [x], Object.create(null), l))));
      },
      chr(args) { return Str(String.fromCodePoint(num(args[0]))); },
      /* JaziraCircuit : bytes(4), bytes([1, 2]), bytes("texte", "utf-8"). */
      bytes(args, l) { return faireOctets(args, false, l); },
      bytearray(args, l) { return faireOctets(args, true, l); },
      memoryview(args) { return args[0]; },
      ord(args, l) {
        if (args[0].t === "bytes" && args[0].v.length === 1) return Ent(args[0].v[0]);
        if (args[0].t !== "str" || [...args[0].v].length !== 1) {
          throw new ErreurPy("ord() veut UN caractère.", l, "TypeError");
        }
        return Ent(args[0].v.codePointAt(0));
      },
      divmod(args, l) { return Tup([binaire("//", args[0], args[1], l), binaire("%", args[0], args[1], l)]); },
      pow(args, l) { return binaire("**", args[0], args[1], l); },
      hex(args) { const v = num(args[0]); return Str((v < 0 ? "-0x" : "0x") + Math.abs(v).toString(16)); },
      bin(args) { const v = num(args[0]); return Str((v < 0 ? "-0b" : "0b") + Math.abs(v).toString(2)); },
      oct(args) { const v = num(args[0]); return Str((v < 0 ? "-0o" : "0o") + Math.abs(v).toString(8)); },

      /* isinstance(x, int) — « est-ce bien un entier ? ». Sert à
         vérifier une saisie avant de l'utiliser.

         Le second argument est le NOM d'un type, qui est aussi le nom
         d'une fonction de conversion : « int » s'évalue donc en native,
         et c'est son nom qu'on lit. Un tuple de types est accepté, comme
         en Python : isinstance(x, (int, float)). */
      isinstance(args, l) {
        if (args.length < 2) {
          throw new ErreurPy("isinstance() veut une valeur et un type.", l, "TypeError");
        }
        const types = args[1].t === "tuple" ? args[1].v : [args[1]];
        /* Un objet est une instance de sa classe ET de chacun de ses
           ancêtres : isinstance(chien, Animal) rend True. */
        const x = args[0];
        if (x.t === "objet") {
          const fam = x.classe.exception ? familleDe(x.classe) : [];
          return Bool(types.some((c) => c.t === "classe" ? x.classe.mro.indexOf(c) >= 0
            : c.t === "native" && (c.nom === "object" || fam.indexOf(c.nom) >= 0)));
        }
        if (x.t === "exception") {
          return Bool(types.some((c) => c.t === "native" && (FAMILLES[x.classe] || []).indexOf(c.nom) >= 0));
        }
        const attendus = types.filter((a) => a.t !== "classe").map((a) => {
          if (a.t !== "native") {
            throw new ErreurPy("isinstance() : le second argument doit être un type "
              + "(int, float, str, bool, list, tuple, set, dict) ou une classe.", l, "TypeError");
          }
          return a.nom;
        });
        const reel = typeNom(x);
        /* En Python, un booléen EST un entier : isinstance(True, int)
           rend True. La bizarrerie est vraie, donc on la garde. */
        return Bool(attendus.some((n) => n === reel
          || (n === "int" && reel === "bool")
          || (n === "float" && reel === "int" && false)));
      },

      /* ── Les exceptions, comme VALEURS ──
         « raise ValueError("port invalide") » appelle ici : la native
         fabrique l'objet, et « raise » le transforme en erreur. Les
         mêmes noms servent après « except ». */
      ValueError(args, l) { return exc("ValueError", args); },
      TypeError(args, l) { return exc("TypeError", args); },
      KeyError(args, l) { return exc("KeyError", args); },
      IndexError(args, l) { return exc("IndexError", args); },
      ZeroDivisionError(args, l) { return exc("ZeroDivisionError", args); },
      NameError(args, l) { return exc("NameError", args); },
      AttributeError(args, l) { return exc("AttributeError", args); },
      FileNotFoundError(args, l) { return exc("FileNotFoundError", args); },
      PermissionError(args, l) { return exc("PermissionError", args); },
      OSError(args, l) { return exc("OSError", args); },
      Exception(args, l) { return exc("Exception", args); },
      BaseException(args, l) { return exc("BaseException", args); },
      UnicodeError(args, l) { return exc("UnicodeError", args); },
      OverflowError(args, l) { return exc("OverflowError", args); },
      MemoryError(args, l) { return exc("MemoryError", args); },
      KeyboardInterrupt(args, l) { return exc("KeyboardInterrupt", args); },
      /* NotImplementedError : la méthode « à écrire dans la classe
         fille » — le geste de la classe abstraite, en programmation
         objet. */
      NotImplementedError(args, l) { return exc("NotImplementedError", args); },
      RuntimeError(args, l) { return exc("RuntimeError", args); },
      AssertionError(args, l) { return exc("AssertionError", args); },
      LookupError(args, l) { return exc("LookupError", args); },
      ArithmeticError(args, l) { return exc("ArithmeticError", args); },
      EOFError(args, l) { return exc("EOFError", args); },

      /* ── open() ──
         Le disque est en mémoire, et il ne survit pas au programme :
         c'est exactement ce qu'il faut pour un exercice, qui écrit son
         fichier puis le relit. Les trois modes courants : 'r', 'w', 'a'.

         Un fichier absent en lecture lève FileNotFoundError — la vraie
         classe, celle qu'un « except » attrape. */
      open(args, l) {
        const nom = args[0] && args[0].t === "str" ? args[0].v : null;
        if (nom === null) throw new ErreurPy("open() veut un nom de fichier.", l,
          "TypeError");
        const mode = args.length > 1 && args[1].t === "str" ? args[1].v : "r";
        if (["r", "w", "a", "r+", "rt", "wt", "at", "rb", "wb", "ab"].indexOf(mode) < 0) {
          throw new ErreurPy("open() : le mode « " + mode + " » n'est pas géré. "
            + "Les trois du cours sont 'r' (lire), 'w' (écrire en remplaçant) "
            + "et 'a' (ajouter à la fin).", l, "ValueError");
        }
        const lecture = mode[0] === "r";
        if (lecture && !(nom in disque)) {
          throw new ErreurPy("[Errno 2] No such file or directory: '" + nom + "'", l,
            "FileNotFoundError");
        }
        surDisque(l, () => {
          if (mode[0] === "w") disque[nom] = "";
          if (mode[0] === "a" && !(nom in disque)) disque[nom] = "";
        });
        return { t: "fichier", nom, mode: mode[0], pos: 0, ouvert: true, binaire: mode[1] === "b" };
      },
    };

    /* ── Les modules (15 déc. 2026) ───────────────────────────────────
       Ceux d'une calculatrice d'examen, dont se servent les exercices
       courants : math, random, time. Les fonctions sont celles de Python, avec
       ses messages (« math domain error ») et ses types : sqrt(4) rend le
       flottant 2.0, floor(2.5) rend l'entier 2.
       Le hasard a sa propre graine : random.seed(3) redonne la même suite,
       ce qui permet de refaire un tirage pour le corriger. */
    const MODULES_ABSENTS = {
      ion: "la lecture du clavier : un programme d'ici tourne d'une traite, sans attendre de touche",
    };
    const MODULES_LA = "math, cmath, random, time, datetime, turtle, kandinsky, matplotlib.pyplot, numpy";
    /* Les modules écrits EN PYTHON, et exécutés par l'interprète lui-même :
       leurs classes ont alors tout ce que les classes du cours ont
       (méthodes spéciales, comparaisons, héritage). datetime (20 déc.
       2026) : date, datetime, timedelta, strftime ; écrit pour
       l'exercice des vélos du chapitre de programmation objet, et
       comparé au vrai module sur 12 lignes de sorties, à l'identique. */
    const MODULES_PY = {
      datetime: [
    "_JOURS_MOIS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]",
    "_NOMS_JOURS = [\"Monday\", \"Tuesday\", \"Wednesday\", \"Thursday\", \"Friday\", \"Saturday\", \"Sunday\"]",
    "_NOMS_MOIS = [\"January\", \"February\", \"March\", \"April\", \"May\", \"June\", \"July\",",
    "              \"August\", \"September\", \"October\", \"November\", \"December\"]",
    "MINYEAR = 1",
    "MAXYEAR = 9999",
    "",
    "",
    "def _bissextile(a):",
    "    return a % 4 == 0 and (a % 100 != 0 or a % 400 == 0)",
    "",
    "",
    "def _jours_du_mois(a, m):",
    "    if m == 2 and _bissextile(a):",
    "        return 29",
    "    return _JOURS_MOIS[m - 1]",
    "",
    "",
    "def _ordinal(a, m, j):",
    "    y = a - 1",
    "    n = y * 365 + y // 4 - y // 100 + y // 400",
    "    for k in range(1, m):",
    "        n += _jours_du_mois(a, k)",
    "    return n + j",
    "",
    "",
    "def _depuis_ordinal(n):",
    "    a = (n * 400) // 146097 + 1",
    "    while _ordinal(a, 1, 1) > n:",
    "        a -= 1",
    "    while _ordinal(a + 1, 1, 1) <= n:",
    "        a += 1",
    "    m = 1",
    "    while m < 12 and _ordinal(a, m + 1, 1) <= n:",
    "        m += 1",
    "    return a, m, n - _ordinal(a, m, 1) + 1",
    "",
    "",
    "def _verifier(a, m, j):",
    "    if not MINYEAR <= a <= MAXYEAR:",
    "        raise ValueError(\"year \" + str(a) + \" is out of range\")",
    "    if not 1 <= m <= 12:",
    "        raise ValueError(\"month must be in 1..12, not \" + str(m))",
    "    if not 1 <= j <= _jours_du_mois(a, m):",
    "        raise ValueError(\"day \" + str(j) + \" must be in range 1..\" + str(_jours_du_mois(a, m))",
    "                         + \" for month \" + str(m) + \" in year \" + str(a))",
    "",
    "",
    "def _deux(n):",
    "    return (\"0\" + str(n)) if n < 10 else str(n)",
    "",
    "",
    "def _formater(d, fmt, h, mi, s, us):",
    "    out = \"\"",
    "    i = 0",
    "    while i < len(fmt):",
    "        c = fmt[i]",
    "        if c != \"%\" or i + 1 >= len(fmt):",
    "            out += c",
    "            i += 1",
    "            continue",
    "        x = fmt[i + 1]",
    "        i += 2",
    "        if x == \"d\":",
    "            out += _deux(d.day)",
    "        elif x == \"m\":",
    "            out += _deux(d.month)",
    "        elif x == \"Y\":",
    "            out += \"%04d\" % d.year",
    "        elif x == \"y\":",
    "            out += _deux(d.year % 100)",
    "        elif x == \"H\":",
    "            out += _deux(h)",
    "        elif x == \"I\":",
    "            out += _deux(12 if h % 12 == 0 else h % 12)",
    "        elif x == \"p\":",
    "            out += \"AM\" if h < 12 else \"PM\"",
    "        elif x == \"M\":",
    "            out += _deux(mi)",
    "        elif x == \"S\":",
    "            out += _deux(s)",
    "        elif x == \"f\":",
    "            out += \"%06d\" % us",
    "        elif x == \"A\":",
    "            out += _NOMS_JOURS[d.weekday()]",
    "        elif x == \"a\":",
    "            out += _NOMS_JOURS[d.weekday()][:3]",
    "        elif x == \"B\":",
    "            out += _NOMS_MOIS[d.month - 1]",
    "        elif x == \"b\":",
    "            out += _NOMS_MOIS[d.month - 1][:3]",
    "        elif x == \"j\":",
    "            out += \"%03d\" % (d.toordinal() - _ordinal(d.year, 1, 1) + 1)",
    "        elif x == \"w\":",
    "            out += str((d.weekday() + 1) % 7)",
    "        elif x == \"%\":",
    "            out += \"%\"",
    "        else:",
    "            out += \"%\" + x",
    "    return out",
    "",
    "",
    "class timedelta:",
    "    def __init__(self, days=0, seconds=0, microseconds=0, milliseconds=0, minutes=0, hours=0, weeks=0):",
    "        total = ((((weeks * 7 + days) * 24 + hours) * 60 + minutes) * 60 + seconds) * 1000000",
    "        total = round(total + milliseconds * 1000 + microseconds)",
    "        j, reste = divmod(total, 86400000000)",
    "        s, u = divmod(reste, 1000000)",
    "        self.days = j",
    "        self.seconds = s",
    "        self.microseconds = u",
    "",
    "    def _us(self):",
    "        return (self.days * 86400 + self.seconds) * 1000000 + self.microseconds",
    "",
    "    def total_seconds(self):",
    "        return self._us() / 1000000",
    "",
    "    def __add__(self, autre):",
    "        if isinstance(autre, timedelta):",
    "            return timedelta(microseconds=self._us() + autre._us())",
    "        return NotImplemented",
    "",
    "    def __sub__(self, autre):",
    "        if isinstance(autre, timedelta):",
    "            return timedelta(microseconds=self._us() - autre._us())",
    "        return NotImplemented",
    "",
    "    def __neg__(self):",
    "        return timedelta(microseconds=-self._us())",
    "",
    "    def __mul__(self, n):",
    "        return timedelta(microseconds=self._us() * n)",
    "",
    "    def __rmul__(self, n):",
    "        return timedelta(microseconds=self._us() * n)",
    "",
    "    def __eq__(self, autre):",
    "        return isinstance(autre, timedelta) and self._us() == autre._us()",
    "",
    "    def __lt__(self, autre):",
    "        return self._us() < autre._us()",
    "",
    "    def __le__(self, autre):",
    "        return self._us() <= autre._us()",
    "",
    "    def __gt__(self, autre):",
    "        return self._us() > autre._us()",
    "",
    "    def __ge__(self, autre):",
    "        return self._us() >= autre._us()",
    "",
    "    def __str__(self):",
    "        mi, s = divmod(self.seconds, 60)",
    "        h, mi = divmod(mi, 60)",
    "        t = str(h) + \":\" + _deux(mi) + \":\" + _deux(s)",
    "        if self.microseconds:",
    "            t += \".\" + \"%06d\" % self.microseconds",
    "        if self.days:",
    "            t = str(self.days) + (\" day, \" if abs(self.days) == 1 else \" days, \") + t",
    "        return t",
    "",
    "    def __repr__(self):",
    "        morceaux = []",
    "        if self.days:",
    "            morceaux.append(\"days=\" + str(self.days))",
    "        if self.seconds:",
    "            morceaux.append(\"seconds=\" + str(self.seconds))",
    "        if self.microseconds:",
    "            morceaux.append(\"microseconds=\" + str(self.microseconds))",
    "        return \"datetime.timedelta(\" + (\", \".join(morceaux) if morceaux else \"0\") + \")\"",
    "",
    "",
    "class date:",
    "    def __init__(self, year, month, day):",
    "        _verifier(year, month, day)",
    "        self.year = year",
    "        self.month = month",
    "        self.day = day",
    "",
    "    @classmethod",
    "    def today(cls):",
    "        t = _maintenant()",
    "        return cls(t[0], t[1], t[2])",
    "",
    "    @classmethod",
    "    def fromordinal(cls, n):",
    "        a, m, j = _depuis_ordinal(n)",
    "        return cls(a, m, j)",
    "",
    "    @classmethod",
    "    def fromisoformat(cls, texte):",
    "        return cls(int(texte[0:4]), int(texte[5:7]), int(texte[8:10]))",
    "",
    "    def toordinal(self):",
    "        return _ordinal(self.year, self.month, self.day)",
    "",
    "    def weekday(self):",
    "        return (self.toordinal() + 6) % 7",
    "",
    "    def isoweekday(self):",
    "        return self.weekday() + 1",
    "",
    "    def replace(self, year=None, month=None, day=None):",
    "        return date(self.year if year is None else year, self.month if month is None else month,",
    "                    self.day if day is None else day)",
    "",
    "    def isoformat(self):",
    "        return \"%04d-%02d-%02d\" % (self.year, self.month, self.day)",
    "",
    "    def strftime(self, fmt):",
    "        return _formater(self, fmt, 0, 0, 0, 0)",
    "",
    "    def _cle(self):",
    "        return (self.toordinal(), 0)",
    "",
    "    def __str__(self):",
    "        return self.isoformat()",
    "",
    "    def __repr__(self):",
    "        return \"datetime.date(\" + str(self.year) + \", \" + str(self.month) + \", \" + str(self.day) + \")\"",
    "",
    "    def __eq__(self, autre):",
    "        return isinstance(autre, date) and self._cle() == autre._cle()",
    "",
    "    def __lt__(self, autre):",
    "        return self._cle() < autre._cle()",
    "",
    "    def __le__(self, autre):",
    "        return self._cle() <= autre._cle()",
    "",
    "    def __gt__(self, autre):",
    "        return self._cle() > autre._cle()",
    "",
    "    def __ge__(self, autre):",
    "        return self._cle() >= autre._cle()",
    "",
    "    def __hash__(self):",
    "        return hash(self._cle())",
    "",
    "    def __add__(self, autre):",
    "        if isinstance(autre, timedelta):",
    "            return date.fromordinal(self.toordinal() + autre.days)",
    "        return NotImplemented",
    "",
    "    def __radd__(self, autre):",
    "        return self.__add__(autre)",
    "",
    "    def __sub__(self, autre):",
    "        if isinstance(autre, timedelta):",
    "            return date.fromordinal(self.toordinal() - autre.days)",
    "        if isinstance(autre, date):",
    "            return timedelta(days=self.toordinal() - autre.toordinal())",
    "        return NotImplemented",
    "",
    "",
    "class datetime(date):",
    "    def __init__(self, year, month, day, hour=0, minute=0, second=0, microsecond=0):",
    "        date.__init__(self, year, month, day)",
    "        if not 0 <= hour <= 23:",
    "            raise ValueError(\"hour must be in 0..23\")",
    "        if not 0 <= minute <= 59:",
    "            raise ValueError(\"minute must be in 0..59\")",
    "        if not 0 <= second <= 59:",
    "            raise ValueError(\"second must be in 0..59\")",
    "        self.hour = hour",
    "        self.minute = minute",
    "        self.second = second",
    "        self.microsecond = microsecond",
    "",
    "    @classmethod",
    "    def now(cls):",
    "        t = _maintenant()",
    "        return cls(t[0], t[1], t[2], t[3], t[4], t[5], t[6])",
    "",
    "    @classmethod",
    "    def today(cls):",
    "        return cls.now()",
    "",
    "    @classmethod",
    "    def fromisoformat(cls, texte):",
    "        d = cls(int(texte[0:4]), int(texte[5:7]), int(texte[8:10]))",
    "        if len(texte) >= 16:",
    "            d.hour = int(texte[11:13])",
    "            d.minute = int(texte[14:16])",
    "        if len(texte) >= 19:",
    "            d.second = int(texte[17:19])",
    "        return d",
    "",
    "    def date(self):",
    "        return date(self.year, self.month, self.day)",
    "",
    "    def _secondes(self):",
    "        return (self.hour * 60 + self.minute) * 60 + self.second",
    "",
    "    def _cle(self):",
    "        return (self.toordinal(), self._secondes() * 1000000 + self.microsecond)",
    "",
    "    def strftime(self, fmt):",
    "        return _formater(self, fmt, self.hour, self.minute, self.second, self.microsecond)",
    "",
    "    def isoformat(self, sep=\"T\"):",
    "        t = date.isoformat(self) + sep + _deux(self.hour) + \":\" + _deux(self.minute) + \":\" + _deux(self.second)",
    "        if self.microsecond:",
    "            t += \".\" + \"%06d\" % self.microsecond",
    "        return t",
    "",
    "    def __str__(self):",
    "        return self.isoformat(\" \")",
    "",
    "    def __repr__(self):",
    "        champs = [self.year, self.month, self.day, self.hour, self.minute]",
    "        if self.second or self.microsecond:",
    "            champs.append(self.second)",
    "        if self.microsecond:",
    "            champs.append(self.microsecond)",
    "        return \"datetime.datetime(\" + \", \".join(str(x) for x in champs) + \")\"",
    "",
    "    def __add__(self, autre):",
    "        if isinstance(autre, timedelta):",
    "            us = (self.toordinal() * 86400 + self._secondes()) * 1000000 + self.microsecond + autre._us()",
    "            return datetime._depuis_us(us)",
    "        return NotImplemented",
    "",
    "    def __sub__(self, autre):",
    "        if isinstance(autre, timedelta):",
    "            return self.__add__(-autre)",
    "        if isinstance(autre, datetime):",
    "            a = (self.toordinal() * 86400 + self._secondes()) * 1000000 + self.microsecond",
    "            b = (autre.toordinal() * 86400 + autre._secondes()) * 1000000 + autre.microsecond",
    "            return timedelta(microseconds=a - b)",
    "        return NotImplemented",
    "",
    "    @classmethod",
    "    def _depuis_us(cls, us):",
    "        j, reste = divmod(us, 86400000000)",
    "        s, u = divmod(reste, 1000000)",
    "        a, m, d = _depuis_ordinal(j)",
    "        return cls(a, m, d, s // 3600, (s // 60) % 60, s % 60, u)"
      ].join("\n") + "\n",
    };
    const modulesFaits = {};
    function module(nom, l) {
      if (modulesFaits[nom]) return modulesFaits[nom];
      /* JaziraCircuit : d'abord les modules fournis par l'appelant, la carte
         et les fichiers du projet. options.modules(nom) rend { source } en
         Python ou { vars } en fonctions natives, ou les deux. */
      const fourni = o.modules ? o.modules(nom) : null;
      if (fourni) {
        const mod = { t: "module", nom, attrs: Object.create(null) };
        modulesFaits[nom] = mod;
        mod.attrs.__name__ = Str(nom);
        if (fourni.vars) Object.assign(mod.attrs, fourni.vars);
        if (fourni.source) {
          const fichier = fourni.fichier || nom + ".py";
          let arbre;
          try { arbre = analyser(lire(fourni.source)); }
          catch (e) { if (e && e.estPy) e.fichier = fichier; throw e; }
          const envM = { vars: mod.attrs, parent: null };
          for (const st of marquer(arbre, fichier)) executerInstruction(st, envM);
        }
        return mod;
      }
      if (o.modules) {
        throw new ErreurPy("Le module « " + nom + " » n'existe pas dans ce simulateur.", l,
          "ImportError");
      }
      if (nom === "ulab.numpy") nom = "numpy";
      if (modulesFaits[nom]) return modulesFaits[nom];
      if (MODULES_PY[nom]) {
        const vars = Object.create(null);
        /* L'heure de l'appareil, en heure locale, pour today() et now(). */
        vars._maintenant = natif("_maintenant", () => {
          const d = new Date();
          return Tup([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(),
            d.getMinutes(), d.getSeconds(), d.getMilliseconds() * 1000].map(Ent));
        });
        vars.__name__ = Str(nom);
        const envMod = { vars, parent: null };
        for (const st of analyser(lire(MODULES_PY[nom]))) executerInstruction(st, envMod);
        return (modulesFaits[nom] = { t: "module", nom, attrs: vars });
      }
      const fab = FABRIQUES[nom];
      if (!fab) {
        const quoi = MODULES_ABSENTS[nom];
        throw new ErreurPy(quoi
          ? "Le module « " + nom + " » (" + quoi + ") n'est pas encore dans cet interprète. "
            + "Ceux qui y sont : " + MODULES_LA + "."
          : "Aucun module ne s'appelle « " + nom + " ». Ceux qui existent ici : "
            + MODULES_LA + ".", l, quoi ? "ImportError" : "ModuleNotFoundError");
      }
      const attrs = {};
      const table = fab();
      for (const k of Object.keys(table)) {
        const v = table[k];
        attrs[k] = typeof v === "function" ? natif(k, v) : v;
      }
      return (modulesFaits[nom] = { t: "module", nom, attrs });
    }
    const reel = (x, l, f) => {
      if (!x || !estNombre(x)) {
        throw new ErreurPy(f + "() attend un nombre, pas un " + (x ? typeNom(x) : "rien") + ".",
          l, "TypeError");
      }
      return num(x);
    };
    const domaine = (l) => new ErreurPy("math domain error", l, "ValueError");
    const entierPy = (x, l, f) => {
      if (!x || !(x.t === "int" || x.t === "bool")) {
        throw new ErreurPy(f + "() attend un entier.", l, "TypeError");
      }
      return num(x);
    };
    function erfPy(x) {
      /* série de Taylor près de 0, fraction continue au loin : 15 chiffres */
      const t = Math.abs(x);
      if (t < 2.5) {
        let s = t, terme = t, k = 0;
        while (Math.abs(terme) > 1e-17 * Math.abs(s)) {
          k++; terme *= -t * t / k; s += terme / (2 * k + 1);
        }
        return Math.sign(x) * 2 / Math.sqrt(Math.PI) * s;
      }
      let f = 0;
      for (let k = 60; k >= 1; k--) f = k / 2 / (t + f);
      const c = Math.exp(-t * t) / Math.sqrt(Math.PI) / (t + f);
      return Math.sign(x) * (1 - c);
    }
    function lgammaPy(x) {
      const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028,
        771.32342877765313, -176.61502916214059, 12.507343278686905,
        -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
      if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgammaPy(1 - x);
      x -= 1;
      let a = c[0];
      const t = x + g + 0.5;
      for (let k = 1; k < 9; k++) a += c[k] / (x + k);
      return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
    }
    function gammaPy(x, l) {
      if (Number.isInteger(x) && x <= 0) throw domaine(l);
      if (Number.isInteger(x) && x <= 171) { let p = 1; for (let k = 2; k < x; k++) p *= k; return p; }
      const signe = x > 0 || Math.floor(-x) % 2 === 1 ? 1 : -1;
      return signe * Math.exp(lgammaPy(x));
    }
    /* Le hasard qu'on peut rejouer : xoshiro128** sur une graine. */
    let etatHasard = null;
    function graine(v) {
      let h = 2166136261 >>> 0;
      const t = String(v);
      for (let k = 0; k < t.length; k++) { h ^= t.charCodeAt(k); h = Math.imul(h, 16777619) >>> 0; }
      const sm = () => { h = (h + 0x9e3779b9) >>> 0; let z = h;
        z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0; z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
        return (z ^ (z >>> 16)) >>> 0; };
      etatHasard = [sm(), sm(), sm(), sm()];
    }
    function hasard() {
      if (!etatHasard) graine(Date.now() + ":" + Math.random());
      const s = etatHasard;
      const r = Math.imul(((Math.imul(s[1], 5) << 7) | (Math.imul(s[1], 5) >>> 25)), 9) >>> 0;
      const t = (s[1] << 9) >>> 0;
      s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]; s[2] ^= t;
      s[3] = ((s[3] << 11) | (s[3] >>> 21)) >>> 0;
      return r / 4294967296;
    }
    const entreAetB = (a, b) => a + Math.floor(hasard() * (b - a + 1));
    const FABRIQUES = {
      /* cmath (15 déc. 2026) : les fonctions des complexes, celles d'un
         exercice courant. Chacune rend un complexe, même pour un réel :
         cmath.sqrt(-4) vaut 2j, cmath.sqrt(4) vaut (2+0j). */
      cmath: () => {
        const Z = (a, l, f) => {
          const x = a[0];
          if (!x || !(estNombre(x) || x.t === "complex"))
            throw new ErreurPy(f + "() attend un nombre.", l, "TypeError");
          return enCpx(x);
        };
        const exp = (z) => Cpx(Math.exp(z.re) * Math.cos(z.im), Math.exp(z.re) * Math.sin(z.im));
        const log = (z, l) => {
          if (z.re === 0 && z.im === 0) throw new ErreurPy("math domain error", l, "ValueError");
          return Cpx(Math.log(Math.hypot(z.re, z.im)), Math.atan2(z.im, z.re));
        };
        const sqrt = (z) => {
          const m = Math.hypot(z.re, z.im);
          const re = Math.sqrt((m + z.re) / 2), im = Math.sqrt((m - z.re) / 2);
          return Cpx(re, z.im < 0 || (z.im === 0 && Object.is(z.im, -0)) ? -im : im);
        };
        const mul = (a, b) => Cpx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
        return {
          pi: Flo(Math.PI), e: Flo(Math.E), tau: Flo(2 * Math.PI),
          sqrt: (a, n, l) => sqrt(Z(a, l, "sqrt")),
          exp: (a, n, l) => exp(Z(a, l, "exp")),
          log: (a, n, l) => {
            const r = log(Z(a, l, "log"), l);
            if (a.length < 2) return r;
            const b = log(enCpx(a[1]), l), d = b.re * b.re + b.im * b.im;
            return Cpx((r.re * b.re + r.im * b.im) / d, (r.im * b.re - r.re * b.im) / d);
          },
          log10: (a, n, l) => { const r = log(Z(a, l, "log10"), l); return Cpx(r.re / Math.LN10, r.im / Math.LN10); },
          phase: (a, n, l) => { const z = Z(a, l, "phase"); return Flo(Math.atan2(z.im, z.re)); },
          polar: (a, n, l) => { const z = Z(a, l, "polar"); return Tup([Flo(Math.hypot(z.re, z.im)), Flo(Math.atan2(z.im, z.re))]); },
          rect: (a, n, l) => {
            const r = reel(a[0], l, "rect"), t = reel(a[1], l, "rect");
            return Cpx(r * Math.cos(t), r * Math.sin(t));
          },
          cos: (a, n, l) => { const z = Z(a, l, "cos"); return Cpx(Math.cos(z.re) * Math.cosh(z.im), -Math.sin(z.re) * Math.sinh(z.im)); },
          sin: (a, n, l) => { const z = Z(a, l, "sin"); return Cpx(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im)); },
          isclose: (a, n, l) => {
            const x = Z(a, l, "isclose"), y = enCpx(a[1]);
            const tol = Math.max(1e-9 * Math.max(Math.hypot(x.re, x.im), Math.hypot(y.re, y.im)), 0);
            return Bool(Math.hypot(x.re - y.re, x.im - y.im) <= tol);
          },
          _mul: mul,
        };
      },
      math: () => {
        const f1 = (nom, fn, verif) => (a, n, l) => {
          if (a.length !== 1) throw new ErreurPy(nom + "() prend un argument.", l, "TypeError");
          const x = reel(a[0], l, nom);
          if (verif && !verif(x)) throw domaine(l);
          return Flo(fn(x));
        };
        return {
          pi: Flo(Math.PI), e: Flo(Math.E), tau: Flo(2 * Math.PI),
          inf: Flo(Infinity), nan: Flo(NaN),
          sqrt: f1("sqrt", Math.sqrt, (x) => x >= 0),
          exp: f1("exp", Math.exp),
          log: (a, n, l) => {
            const x = reel(a[0], l, "log");
            if (x <= 0) throw domaine(l);
            if (a.length > 1) {
              const b = reel(a[1], l, "log");
              if (b <= 0 || b === 1) throw domaine(l);
              return Flo(Math.log(x) / Math.log(b));
            }
            return Flo(Math.log(x));
          },
          log10: f1("log10", Math.log10, (x) => x > 0),
          log2: f1("log2", Math.log2, (x) => x > 0),
          sin: f1("sin", Math.sin), cos: f1("cos", Math.cos), tan: f1("tan", Math.tan),
          asin: f1("asin", Math.asin, (x) => x >= -1 && x <= 1),
          acos: f1("acos", Math.acos, (x) => x >= -1 && x <= 1),
          atan: f1("atan", Math.atan),
          atan2: (a, n, l) => Flo(Math.atan2(reel(a[0], l, "atan2"), reel(a[1], l, "atan2"))),
          sinh: f1("sinh", Math.sinh), cosh: f1("cosh", Math.cosh), tanh: f1("tanh", Math.tanh),
          asinh: f1("asinh", Math.asinh),
          acosh: f1("acosh", Math.acosh, (x) => x >= 1),
          atanh: f1("atanh", Math.atanh, (x) => x > -1 && x < 1),
          degrees: f1("degrees", (x) => x * 180 / Math.PI),
          radians: f1("radians", (x) => x * Math.PI / 180),
          hypot: (a, n, l) => Flo(Math.hypot(...a.map((x) => reel(x, l, "hypot")))),
          fabs: f1("fabs", Math.abs),
          ceil: (a, n, l) => Ent(Math.ceil(reel(a[0], l, "ceil"))),
          floor: (a, n, l) => Ent(Math.floor(reel(a[0], l, "floor"))),
          trunc: (a, n, l) => Ent(Math.trunc(reel(a[0], l, "trunc"))),
          pow: (a, n, l) => {
            const x = reel(a[0], l, "pow"), y = reel(a[1], l, "pow");
            if (x < 0 && !Number.isInteger(y)) throw domaine(l);
            if (x === 0 && y < 0) throw domaine(l);
            return Flo(Math.pow(x, y));
          },
          fmod: (a, n, l) => {
            const x = reel(a[0], l, "fmod"), y = reel(a[1], l, "fmod");
            if (y === 0) throw domaine(l);
            return Flo(x % y);
          },
          copysign: (a, n, l) => {
            const x = Math.abs(reel(a[0], l, "copysign")), y = reel(a[1], l, "copysign");
            return Flo(y < 0 || Object.is(y, -0) ? -x : x);
          },
          factorial: (a, n, l) => {
            const k = entierPy(a[0], l, "factorial");
            if (k < 0) throw new ErreurPy("factorial() not defined for negative values", l, "ValueError");
            let p = 1;
            for (let j = 2; j <= k; j++) p *= j;
            return Ent(p);
          },
          gcd: (a, n, l) => {
            let r = 0;
            for (const x of a) {
              let y = Math.abs(entierPy(x, l, "gcd"));
              while (y) { [r, y] = [y, r % y]; }
            }
            return Ent(r);
          },
          comb: (a, n, l) => {
            const nn = entierPy(a[0], l, "comb"), k = entierPy(a[1], l, "comb");
            if (nn < 0 || k < 0) throw new ErreurPy("comb() : n et k doivent être positifs.", l, "ValueError");
            if (k > nn) return Ent(0);
            let c = 1;
            for (let j = 1; j <= Math.min(k, nn - k); j++) c = c * (nn - j + 1) / j;
            return Ent(Math.round(c));
          },
          isnan: (a, n, l) => Bool(Number.isNaN(reel(a[0], l, "isnan"))),
          isinf: (a, n, l) => { const x = reel(a[0], l, "isinf"); return Bool(x === Infinity || x === -Infinity); },
          isfinite: (a, n, l) => Bool(Number.isFinite(reel(a[0], l, "isfinite"))),
          erf: f1("erf", erfPy), erfc: f1("erfc", (x) => 1 - erfPy(x)),
          gamma: (a, n, l) => Flo(gammaPy(reel(a[0], l, "gamma"), l)),
          lgamma: (a, n, l) => {
            const x = reel(a[0], l, "lgamma");
            if (Number.isInteger(x) && x <= 0) throw domaine(l);
            return Flo(lgammaPy(x));
          },
          modf: (a, n, l) => {
            const x = reel(a[0], l, "modf"), e = Math.trunc(x);
            return Tup([Flo(x - e), Flo(e)]);
          },
          frexp: (a, n, l) => {
            const x = reel(a[0], l, "frexp");
            if (x === 0 || !Number.isFinite(x)) return Tup([Flo(x), Ent(0)]);
            let e = Math.ceil(Math.log2(Math.abs(x)));
            let m = x / Math.pow(2, e);
            if (Math.abs(m) >= 1) { m /= 2; e += 1; }
            if (Math.abs(m) < 0.5) { m *= 2; e -= 1; }
            return Tup([Flo(m), Ent(e)]);
          },
          ldexp: (a, n, l) => Flo(reel(a[0], l, "ldexp") * Math.pow(2, entierPy(a[1], l, "ldexp"))),
        };
      },
      random: () => ({
        random: () => Flo(hasard()),
        seed: (a) => { graine(a.length ? ecrire(a[0]) : Date.now() + ":" + Math.random()); return Nul; },
        uniform: (a, n, l) => {
          const x = reel(a[0], l, "uniform"), y = reel(a[1], l, "uniform");
          return Flo(x + (y - x) * hasard());
        },
        randint: (a, n, l) => {
          const x = entierPy(a[0], l, "randint"), y = entierPy(a[1], l, "randint");
          if (y < x) throw new ErreurPy("randint(a, b) : il faut a ⩽ b.", l, "ValueError");
          return Ent(entreAetB(x, y));
        },
        randrange: (a, n, l) => {
          let debut = 0, fin, pas = 1;
          if (a.length === 1) fin = entierPy(a[0], l, "randrange");
          else {
            debut = entierPy(a[0], l, "randrange"); fin = entierPy(a[1], l, "randrange");
            if (a.length > 2) pas = entierPy(a[2], l, "randrange");
          }
          if (pas === 0) throw new ErreurPy("randrange() : le pas ne peut pas valoir 0.", l, "ValueError");
          const nb = Math.ceil((fin - debut) / pas);
          if (nb <= 0) throw new ErreurPy("randrange() : l'intervalle est vide.", l, "ValueError");
          return Ent(debut + pas * Math.floor(hasard() * nb));
        },
        choice: (a, n, l) => {
          const el = elements(a[0], l);
          if (!el.length) throw new ErreurPy("choice() : la liste est vide.", l, "IndexError");
          return el[Math.floor(hasard() * el.length)];
        },
        shuffle: (a, n, l) => {
          if (!a[0] || a[0].t !== "list") throw new ErreurPy("shuffle() attend une liste.", l, "TypeError");
          const t = a[0].v;
          for (let k = t.length - 1; k > 0; k--) {
            const j = Math.floor(hasard() * (k + 1));
            [t[k], t[j]] = [t[j], t[k]];
          }
          return Nul;
        },
        getrandbits: (a, n, l) => {
          const k = entierPy(a[0], l, "getrandbits");
          if (k < 0 || k > 32) throw new ErreurPy("getrandbits(k) : k de 0 à 32 ici.", l, "ValueError");
          return Ent(Math.floor(hasard() * Math.pow(2, k)));
        },
      }),
      time: () => ({
        /* Un programme ici s'exécute d'un bloc, puis s'affiche : attendre
           ne montrerait rien de plus. sleep() ne bloque donc pas la page. */
        sleep: () => Nul,
        monotonic: () => Flo((typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000),
        time: () => Flo(Date.now() / 1000),
      }),
    };

    /* ── L'écran de dessin (15 déc. 2026) ─────────────────────────────
       320 × 222 points, la taille de l'écran Python de la calculatrice.
       kandinsky, turtle et matplotlib.pyplot y peignent ; la page
       l'affiche à la fin du programme. Les points sont gardés ici, en
       mémoire : get_pixel relit ce qu'on a peint, et les bancs d'essai
       tournent sans navigateur. Le texte est rangé à part : la page le
       pose par-dessus, à sa place. */
    const ECRAN_L = 320, ECRAN_H = 222;
    let ecran = null;
    function lEcran() {
      if (!ecran) {
        ecran = { largeur: ECRAN_L, hauteur: ECRAN_H,
                  px: new Uint8Array(ECRAN_L * ECRAN_H * 3).fill(255),
                  textes: [], tortue: null };
      }
      return ecran;
    }
    const NOMS_COULEURS = {
      black: [0, 0, 0], k: [0, 0, 0], white: [255, 255, 255], w: [255, 255, 255],
      red: [255, 0, 0], r: [255, 0, 0], green: [0, 160, 0], g: [0, 160, 0],
      blue: [0, 0, 255], b: [0, 0, 255], yellow: [255, 200, 0], y: [255, 200, 0],
      cyan: [0, 180, 210], c: [0, 180, 210], magenta: [210, 0, 210], m: [210, 0, 210],
      orange: [255, 140, 0], pink: [255, 105, 180], purple: [130, 40, 180],
      brown: [140, 85, 30], grey: [128, 128, 128], gray: [128, 128, 128],
      lightgrey: [200, 200, 200], lightgray: [200, 200, 200],
      darkgrey: [80, 80, 80], darkgray: [80, 80, 80],
    };
    let modeCouleur = 255;
    function couleur(x, l) {
      if (x && x.t === "str") {
        const s = x.v.trim().toLowerCase();
        const h = /^#([0-9a-f]{6})$/.exec(s);
        if (h) return [0, 2, 4].map((k) => parseInt(h[1].slice(k, k + 2), 16));
        if (NOMS_COULEURS[s]) return NOMS_COULEURS[s].slice();
        throw new ErreurPy("Couleur inconnue : « " + x.v + " ». On écrit un nom anglais "
          + "(\"red\", \"blue\", \"green\"…), « #ff8800 » ou trois nombres (255, 136, 0).",
          l, "ValueError");
      }
      const t = x && (x.t === "tuple" || x.t === "list") ? x.v.map((y) => reel(y, l, "color"))
              : x && x.t === "ndarray" ? x.v.slice() : null;
      if (!t || t.length !== 3) {
        throw new ErreurPy("Une couleur s'écrit avec trois nombres, rouge, vert, bleu : "
          + "(255, 0, 0) pour le rouge.", l, "TypeError");
      }
      const sur1 = modeCouleur === 1 || (t.every((v) => v <= 1) && t.some((v) => !Number.isInteger(v)));
      return t.map((v) => Math.max(0, Math.min(255, Math.round(sur1 ? v * 255 : v))));
    }
    let dansTortue = 0;
    function point(e, x, y, c) {
      if (e.journal && !dansTortue) e.melange = true;
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= ECRAN_L || y >= ECRAN_H) return;
      const k = (y * ECRAN_L + x) * 3;
      e.px[k] = c[0]; e.px[k + 1] = c[1]; e.px[k + 2] = c[2];
    }
    function pave(e, x, y, w, h, c) {
      if (e.journal && !dansTortue) e.melange = true;
      x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
      if (w < 0) { x += w; w = -w; }
      if (h < 0) { y += h; h = -h; }
      const x0 = Math.max(0, x), y0 = Math.max(0, y);
      const x1 = Math.min(ECRAN_L, x + w), y1 = Math.min(ECRAN_H, y + h);
      for (let j = y0; j < y1; j++) {
        for (let i = x0; i < x1; i++) {
          const k = (j * ECRAN_L + i) * 3;
          e.px[k] = c[0]; e.px[k + 1] = c[1]; e.px[k + 2] = c[2];
        }
      }
      /* un texte recouvert par le pavé disparaît avec ce qu'il y avait dessous */
      e.textes = e.textes.filter((t) => {
        const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
        return !(cx >= x0 && cx < x1 && cy >= y0 && cy < y1);
      });
    }
    function trait(e, xa, ya, xb, yb, c, ep) {
      xa = Math.round(xa); ya = Math.round(ya); xb = Math.round(xb); yb = Math.round(yb);
      if (!isFinite(xa + ya + xb + yb)) return;
      /* hors de l'écran de beaucoup : on ne parcourt pas des millions de points */
      if (Math.max(Math.abs(xa), Math.abs(xb), Math.abs(ya), Math.abs(yb)) > 20000) return;
      ep = Math.max(1, Math.round(ep || 1));
      const d = Math.floor((ep - 1) / 2);
      const dx = Math.abs(xb - xa), dy = -Math.abs(yb - ya);
      const sx = xa < xb ? 1 : -1, sy = ya < yb ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        if (ep === 1) point(e, xa, ya, c);
        else for (let j = 0; j < ep; j++) for (let i = 0; i < ep; i++) point(e, xa - d + i, ya - d + j, c);
        if (xa === xb && ya === yb) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; xa += sx; }
        if (e2 <= dx) { err += dx; ya += sy; }
      }
    }
    function rond(e, cx, cy, r, c) {
      for (let j = -Math.ceil(r); j <= Math.ceil(r); j++) {
        for (let i = -Math.ceil(r); i <= Math.ceil(r); i++) {
          if (i * i + j * j <= r * r + r * 0.6) point(e, cx + i, cy + j, c);
        }
      }
    }
    /* Deux tailles de lettres : la grande de draw_string (10 × 18 points
       par caractère), la petite des graduations et de turtle.write. */
    const LETTRES = { grand: [10, 18], petit: [7, 14] };
    function ecrireTexte(e, s, x, y, c, fond, taille) {
      const [cw, ch] = LETTRES[taille];
      const w = [...s].length * cw;
      if (fond) pave(e, x, y, w, ch, fond);
      e.textes.push({ s, x: Math.round(x), y: Math.round(y), w, h: ch, c, taille });
    }
    const kw = (n, nom, def) => (n && n[nom] !== undefined ? n[nom] : def);
    const enNombres = (x, l, f) => {
      if (x.t === "ndarray") return x.v.slice();
      if (estNombre(x)) return [num(x)];
      return elements(x, l).map((y) => reel(y, l, f));
    };

    /* ── numpy : le tableau de nombres ────────────────────────────────
       Comme sur la calculatrice, un tableau contient des flottants, sur
       une ou deux dimensions, et les opérations se font case par case :
       « a * 2 » double chaque case. */
    const Tab = (v, forme, bool) => ({ t: "ndarray", v, forme: forme || [v.length], bool: !!bool });
    const caseDe = (a, k) => (a.bool ? Bool(a.v[k]) : Flo(a.v[k]));
    function versTab(x, l, f) {
      if (x.t === "ndarray") return Tab(x.v.slice(), x.forme.slice(), x.bool);
      if (estNombre(x)) return Tab([num(x)], [1]);
      const el = elements(x, l);
      if (el.length && el.every((y) => y.t === "list" || y.t === "tuple" || y.t === "ndarray")) {
        const lignes = el.map((y) => enNombres(y, l, f || "array"));
        const n = lignes[0].length;
        if (lignes.some((li) => li.length !== n)) {
          throw new ErreurPy("Les lignes d'un tableau doivent avoir la même longueur.", l, "ValueError");
        }
        return Tab([].concat(...lignes), [lignes.length, n]);
      }
      const bool = el.length > 0 && el.every((y) => y.t === "bool");
      return Tab(el.map((y) => reel(y, l, f || "array")), [el.length], bool);
    }
    const formeTxt = (f) => "(" + f.join(", ") + (f.length === 1 ? ",)" : ")");
    /* Deux opérandes à la même forme : un nombre s'étend à tout le
       tableau, une ligne s'étend à chaque ligne d'un tableau 2D. */
    function aligner(a, b, l) {
      const A = a.t === "ndarray" ? a : null, B = b.t === "ndarray" ? b : null;
      if (!A && !estNombre(a)) return null;
      if (!B && !estNombre(b)) return null;
      const fa = A ? A.forme : null, fb = B ? B.forme : null;
      const forme = fa && fb ? (fa.length >= fb.length ? fa : fb) : (fa || fb);
      const n = forme.reduce((p, q) => p * q, 1);
      const lire = (T, x) => {
        if (!T) { const s = num(x); return () => s; }
        if (T.v.length === n) return (k) => T.v[k];
        if (T.v.length === 1) return () => T.v[0];
        if (forme.length === 2 && T.forme.length === 1 && T.v.length === forme[1]) return (k) => T.v[k % forme[1]];
        throw new ErreurPy("Formes incompatibles : " + formeTxt(fa || [1]) + " et "
          + formeTxt(fb || [1]) + ".", l, "ValueError");
      };
      return { forme, n, x: lire(A, a), y: lire(B, b) };
    }
    const OPS_TAB = {
      "+": (x, y) => x + y, "-": (x, y) => x - y, "*": (x, y) => x * y,
      "/": (x, y) => x / y, "//": (x, y) => Math.floor(x / y),
      "%": (x, y) => (y === 0 ? NaN : ((x % y) + y) % y), "**": (x, y) => Math.pow(x, y),
    };
    const COMP_TAB = {
      "<": (x, y) => x < y, "<=": (x, y) => x <= y, ">": (x, y) => x > y,
      ">=": (x, y) => x >= y, "==": (x, y) => x === y, "!=": (x, y) => x !== y,
    };
    function opTab(op, a, b, l, comp) {
      const f = (comp ? COMP_TAB : OPS_TAB)[op];
      const al = f && aligner(a, b, l);
      if (!al) {
        throw new ErreurPy("L'opérateur « " + op + " » ne s'applique pas à un " + typeNom(a)
          + " et un " + typeNom(b) + ".", l, "TypeError");
      }
      const v = new Array(al.n);
      for (let k = 0; k < al.n; k++) v[k] = f(al.x(k), al.y(k));
      return Tab(v, al.forme.slice(), !!comp);
    }
    function rangsTranche(long, a, b, pas, l) {
      pas = pas === null || pas === undefined ? 1 : pas;
      if (pas === 0) throw new ErreurPy("Le pas d'une tranche ne peut pas être nul.", l);
      if (a === null || a === undefined) a = pas > 0 ? 0 : long - 1;
      else if (a < 0) a += long;
      if (b === null || b === undefined) b = pas > 0 ? long : -1;
      else if (b < 0) b += long;
      const out = [];
      if (pas > 0) {
        a = Math.max(0, Math.min(long, a)); b = Math.max(0, Math.min(long, b));
        for (let k = a; k < b; k += pas) out.push(k);
      } else {
        a = Math.max(-1, Math.min(long - 1, a)); b = Math.max(-1, Math.min(long, b));
        for (let k = a; k > b; k += pas) out.push(k);
      }
      return out;
    }
    function rangTab(k, long, l) {
      if (k < 0) k += long;
      if (k < 0 || k >= long) {
        throw new ErreurPy("Indice hors du tableau (0 à " + (long - 1) + ").", l, "IndexError");
      }
      return k;
    }
    /* a[i], a[i, j], a[:, j], a[1:3] — chaque partie est un rang ou une tranche */
    function choisirTab(a, parts, l) {
      if (parts.length > a.forme.length) {
        throw new ErreurPy("Trop d'indices pour un tableau à " + a.forme.length + " dimension(s).",
          l, "IndexError");
      }
      const axes = a.forme.map((n, d) => {
        const p = parts[d];
        if (!p) return { rangs: Array.from({ length: n }, (_, k) => k), garde: true };
        if (p.tranche) return { rangs: rangsTranche(n, p.a, p.b, p.pas, l), garde: true };
        return { rangs: [rangTab(p.i, n, l)], garde: false };
      });
      if (a.forme.length === 1) {
        const r = axes[0];
        return r.garde ? Tab(r.rangs.map((k) => a.v[k]), [r.rangs.length], a.bool) : caseDe(a, r.rangs[0]);
      }
      const c = a.forme[1], v = [];
      for (const i of axes[0].rangs) for (const j of axes[1].rangs) v.push(a.v[i * c + j]);
      const forme = axes.filter((x) => x.garde).map((x) => x.rangs.length);
      if (!forme.length) return caseDe(a, axes[0].rangs[0] * c + axes[1].rangs[0]);
      return Tab(v, forme, a.bool);
    }
    function partiesIndex(idx, l) {
      const un = (x) => {
        if (x.t === "tranche") return { tranche: true, a: x.a, b: x.b, pas: x.pas };
        if (x.t === "int" || x.t === "bool") return { tranche: false, i: num(x) };
        throw new ErreurPy("Un tableau s'indexe par des entiers.", l, "IndexError");
      };
      return idx.t === "tuple" ? idx.v.map(un) : [un(idx)];
    }
    function indexerTab(a, idx, l) {
      if (idx.t === "ndarray" && idx.bool) {
        if (idx.v.length !== a.v.length) throw new ErreurPy("Le masque n'a pas la taille du tableau.", l, "IndexError");
        return Tab(a.v.filter((x, k) => idx.v[k]), undefined, a.bool);
      }
      return choisirTab(a, partiesIndex(idx, l), l);
    }
    function poserTab(a, idx, val, l) {
      let rangs;
      if (idx.t === "ndarray" && idx.bool) rangs = a.v.map((x, k) => k).filter((k) => idx.v[k]);
      else {
        const parts = partiesIndex(idx, l);
        const pos = a.forme.map((n, d) => {
          const p = parts[d];
          if (!p) return Array.from({ length: n }, (_, k) => k);
          return p.tranche ? rangsTranche(n, p.a, p.b, p.pas, l) : [rangTab(p.i, n, l)];
        });
        rangs = a.forme.length === 1 ? pos[0]
          : [].concat(...pos[0].map((i) => pos[1].map((j) => i * a.forme[1] + j)));
      }
      const src = enNombres(val, l, "=");
      if (src.length !== 1 && src.length !== rangs.length) {
        throw new ErreurPy("On range " + src.length + " valeurs dans " + rangs.length + " cases.", l, "ValueError");
      }
      rangs.forEach((k, i) => { a.v[k] = src.length === 1 ? src[0] : src[i]; });
    }
    function transposer(a) {
      if (a.forme.length === 1) return Tab(a.v.slice(), a.forme.slice(), a.bool);
      const [r, c] = a.forme, v = new Array(r * c);
      for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) v[j * r + i] = a.v[i * c + j];
      return Tab(v, [c, r], a.bool);
    }
    function reformer(a, f, l) {
      const forme = (f.t === "tuple" || f.t === "list" ? f.v : [f]).map((x) => entierPy(x, l, "reshape"));
      const n = forme.reduce((p, q) => p * q, 1);
      if (n !== a.v.length || forme.length > 2) {
        throw new ErreurPy("reshape : " + a.v.length + " cases ne font pas la forme " + formeTxt(forme) + ".", l, "ValueError");
      }
      return Tab(a.v.slice(), forme, a.bool);
    }
    /* sum, mean… sur tout le tableau, ou par colonne (axis=0) / ligne (axis=1) */
    function reduire(a, n, l, f) {
      const axe = kw(n, "axis", Nul);
      if (axe.t === "none" || a.forme.length === 1) return Flo(f(a.v));
      const [r, c] = a.forme, out = [];
      if (num(axe) === 0) for (let j = 0; j < c; j++) out.push(f(Array.from({ length: r }, (_, i) => a.v[i * c + j])));
      else for (let i = 0; i < r; i++) out.push(f(a.v.slice(i * c, i * c + c)));
      return Tab(out);
    }
    const somme = (t) => t.reduce((p, q) => p + q, 0);
    const moyenne = (t) => somme(t) / t.length;
    const ecartType = (ddof) => (t) => {
      const m = moyenne(t);
      return Math.sqrt(somme(t.map((x) => (x - m) * (x - m))) / (t.length - ddof));
    };
    const mediane = (t) => {
      const s = t.slice().sort((p, q) => p - q), m = s.length >> 1;
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    };
    const videInterdit = (t, l, f) => {
      if (!t.length) throw new ErreurPy(f + "() sur un tableau vide.", l, "ValueError");
      return t;
    };
    function arrondiPair(x, d) {
      const p = Math.pow(10, d), y = x * p, r = Math.round(y);
      const ex = Math.abs(y - Math.trunc(y)) === 0.5 ? (r % 2 === 0 ? r : r - 1) : r;
      return ex / p;
    }
    function produit(a, b, l) {
      const A = versTab(a, l, "dot"), B = versTab(b, l, "dot");
      if (A.forme.length === 1 && B.forme.length === 1) {
        if (A.v.length !== B.v.length) throw new ErreurPy("dot : les deux vecteurs n'ont pas la même taille.", l, "ValueError");
        return Flo(somme(A.v.map((x, k) => x * B.v[k])));
      }
      const [r, m] = A.forme.length === 2 ? A.forme : [1, A.v.length];
      const [m2, c] = B.forme.length === 2 ? B.forme : [B.v.length, 1];
      if (m !== m2) throw new ErreurPy("dot : formes incompatibles " + formeTxt(A.forme) + " et " + formeTxt(B.forme) + ".", l, "ValueError");
      const v = [];
      for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) {
        let s = 0;
        for (let k = 0; k < m; k++) s += A.v[i * m + k] * B.v[k * c + j];
        v.push(s);
      }
      if (A.forme.length === 1) return Tab(v);
      if (B.forme.length === 1) return Tab(v);
      return Tab(v, [r, c]);
    }
    /* Pivot de Gauss : le déterminant, l'inverse, la résolution. */
    /* 1.9999999999999998 devient 2.0 : l'erreur d'arrondi du pivot,
       pas une valeur que l'élève doit lire */
    const net12 = (v) => { const r = parseFloat(v.toPrecision(12)); return Math.abs(r - v) <= 1e-12 * Math.max(1, Math.abs(v)) ? r : v; };
    function gauss(M, n, B, l) {
      const a = M.slice(), b = B ? B.slice() : null;
      let det = 1;
      const w = b ? b.length / n : 0;
      for (let col = 0; col < n; col++) {
        let p = col;
        for (let i = col + 1; i < n; i++) if (Math.abs(a[i * n + col]) > Math.abs(a[p * n + col])) p = i;
        if (Math.abs(a[p * n + col]) < 1e-13) return { det: 0, b: null };
        if (p !== col) {
          det = -det;
          for (let j = 0; j < n; j++) [a[p * n + j], a[col * n + j]] = [a[col * n + j], a[p * n + j]];
          if (b) for (let j = 0; j < w; j++) [b[p * w + j], b[col * w + j]] = [b[col * w + j], b[p * w + j]];
        }
        const piv = a[col * n + col];
        det *= piv;
        for (let i = 0; i < n; i++) {
          if (i === col) continue;
          const f = a[i * n + col] / piv;
          if (!f) continue;
          for (let j = col; j < n; j++) a[i * n + j] -= f * a[col * n + j];
          if (b) for (let j = 0; j < w; j++) b[i * w + j] -= f * b[col * w + j];
        }
      }
      if (b) for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) b[i * w + j] = net12(b[i * w + j] / a[i * n + i]);
      return { det: net12(det), b };
    }
    const carree = (x, l, f) => {
      const A = versTab(x, l, f);
      if (A.forme.length !== 2 || A.forme[0] !== A.forme[1]) {
        throw new ErreurPy(f + "() veut une matrice carrée.", l, "ValueError");
      }
      return A;
    };
    const parCase = (nom, fn) => (a, n, l) => {
      const x = a[0];
      if (!x) throw new ErreurPy(nom + "() attend un nombre ou un tableau.", l, "TypeError");
      if (estNombre(x)) return Flo(fn(num(x)));
      const A = versTab(x, l, nom);
      return Tab(A.v.map(fn), A.forme.slice());
    };
    function formeDe(x, l) {
      return (x.t === "tuple" || x.t === "list" ? x.v : [x]).map((y) => entierPy(y, l, "zeros"));
    }
    const remplir = (forme, val) => Tab(new Array(forme.reduce((p, q) => p * q, 1)).fill(val), forme);

    /* Les méthodes d'un tableau : a.shape, a.sum(), a.reshape((2, 3))… */
    function attributTab(a, nom, l) {
      switch (nom) {
        case "shape": return Tup(a.forme.map(Ent));
        case "size": return Ent(a.v.length);
        case "ndim": return Ent(a.forme.length);
        case "T": return transposer(a);
        case "dtype": return Str(a.bool ? "bool" : "float");
      }
      const M = {
        tolist: () => (a.forme.length === 1 ? Lst(a.v.map((x, k) => caseDe(a, k)))
          : Lst(Array.from({ length: a.forme[0] }, (_, i) =>
            Lst(a.v.slice(i * a.forme[1], (i + 1) * a.forme[1]).map((x) => (a.bool ? Bool(x) : Flo(x))))))),
        reshape: (x) => reformer(a, x.length > 1 ? Tup(x) : x[0], l),
        transpose: () => transposer(a),
        flatten: () => Tab(a.v.slice(), undefined, a.bool),
        copy: () => Tab(a.v.slice(), a.forme.slice(), a.bool),
        sort: () => { a.v.sort((p, q) => p - q); return Nul; },
        sum: (x, n) => reduire(a, n, l, somme),
        mean: (x, n) => reduire(a, n, l, (t) => moyenne(videInterdit(t, l, "mean"))),
        min: (x, n) => reduire(a, n, l, (t) => Math.min(...videInterdit(t, l, "min"))),
        max: (x, n) => reduire(a, n, l, (t) => Math.max(...videInterdit(t, l, "max"))),
        std: (x, n) => reduire(a, n, l, ecartType(num(kw(n, "ddof", Ent(0))))),
        argmin: () => Ent(a.v.indexOf(Math.min(...videInterdit(a.v, l, "argmin")))),
        argmax: () => Ent(a.v.indexOf(Math.max(...videInterdit(a.v, l, "argmax")))),
      };
      if (M[nom]) return natif(nom, (x, n) => M[nom](x, n));
      throw new ErreurPy("Un tableau numpy n'a pas d'attribut « " + nom + " ».", l, "AttributeError");
    }

    const FABRIQUES_DESSIN = {
      kandinsky: () => ({
        color: (a, n, l) => {
          const c = a.length === 3 ? couleur(Tup(a), l) : couleur(a[0], l);
          return Tup(c.map(Ent));
        },
        set_pixel: (a, n, l) => {
          point(lEcran(), reel(a[0], l, "set_pixel"), reel(a[1], l, "set_pixel"), couleur(a[2], l));
          return Nul;
        },
        get_pixel: (a, n, l) => {
          const e = lEcran();
          const x = Math.round(reel(a[0], l, "get_pixel")), y = Math.round(reel(a[1], l, "get_pixel"));
          if (x < 0 || y < 0 || x >= ECRAN_L || y >= ECRAN_H) return Tup([Ent(0), Ent(0), Ent(0)]);
          const k = (y * ECRAN_L + x) * 3;
          return Tup([Ent(e.px[k]), Ent(e.px[k + 1]), Ent(e.px[k + 2])]);
        },
        fill_rect: (a, n, l) => {
          if (a.length < 5) throw new ErreurPy("fill_rect(x, y, largeur, hauteur, couleur).", l, "TypeError");
          pave(lEcran(), reel(a[0], l, "fill_rect"), reel(a[1], l, "fill_rect"),
            reel(a[2], l, "fill_rect"), reel(a[3], l, "fill_rect"), couleur(a[4], l));
          return Nul;
        },
        draw_string: (a, n, l) => {
          if (!a[0] || a[0].t !== "str") throw new ErreurPy("draw_string(texte, x, y) : le texte d'abord.", l, "TypeError");
          ecrireTexte(lEcran(), a[0].v, reel(a[1], l, "draw_string"), reel(a[2], l, "draw_string"),
            a[3] ? couleur(a[3], l) : [0, 0, 0], a[4] ? couleur(a[4], l) : [255, 255, 255], "grand");
          return Nul;
        },
      }),

      /* La tortue : au centre de l'écran, tournée vers la droite, crayon
         baissé. Les angles en degrés, comme en Python. */
      turtle: () => {
        const T = () => {
          const e = lEcran();
          if (!e.journal) {
            /* Le dessin pas à pas (15 déc. 2026) : l'écran tel qu'il est
               quand la tortue arrive, puis chacun de ses gestes. La page
               les rejoue pour qu'on la voie avancer. */
            e.debut = e.px.slice(); e.textes0 = e.textes.length; e.journal = [];
          }
          if (!e.tortue) e.tortue = { x: 0, y: 0, cap: 0, bas: true, c: [0, 0, 0], ep: 1, visible: true };
          return e.tortue;
        };
        const noter = (op) => {
          const e = lEcran(), t = e.tortue;
          if (!e.journal || e.melange) return;
          if (e.journal.length >= 20000) { e.melange = true; return; }
          op.T = t ? { x: t.x, y: t.y, cap: t.cap, c: t.c.slice(), visible: t.visible } : null;
          e.journal.push(op);
        };
        const net = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v);
        const ex = (x) => ECRAN_L / 2 + x, ey = (y) => Math.floor(ECRAN_H / 2) - y;
        const aller = (x, y) => {
          const t = T();
          x = net(x); y = net(y);
          const op = t.bas ? { k: "t", xa: ex(t.x), ya: ey(t.y), xb: ex(x), yb: ey(y), c: t.c.slice(), ep: t.ep } : { k: "m" };
          if (t.bas) trait(lEcran(), ex(t.x), ey(t.y), ex(x), ey(y), t.c, t.ep);
          t.x = x; t.y = y;
          noter(op);
        };
        const avancer = (d) => {
          const t = T(), r = t.cap * Math.PI / 180;
          aller(t.x + d * Math.cos(r), t.y + d * Math.sin(r));
        };
        const tourner = (deg) => { const t = T(); t.cap = net(((t.cap + deg) % 360 + 360) % 360); noter({ k: "m" }); };
        const xy = (a, l, f) => (a.length === 1 ? enNombres(a[0], l, f) : [reel(a[0], l, f), reel(a[1], l, f)]);
        const lireCouleur = (a, l) => (a.length >= 3 ? couleur(Tup(a.slice(0, 3)), l) : couleur(a[0], l));
        const fn = {
          forward: (a, n, l) => { avancer(reel(a[0], l, "forward")); return Nul; },
          backward: (a, n, l) => { avancer(-reel(a[0], l, "backward")); return Nul; },
          right: (a, n, l) => { tourner(-reel(a[0], l, "right")); return Nul; },
          left: (a, n, l) => { tourner(reel(a[0], l, "left")); return Nul; },
          goto: (a, n, l) => { const [x, y] = xy(a, l, "goto"); aller(x, y); return Nul; },
          setheading: (a, n, l) => { T().cap = ((reel(a[0], l, "setheading") % 360) + 360) % 360; return Nul; },
          home: () => { aller(0, 0); T().cap = 0; return Nul; },
          circle: (a, n, l) => {
            /* le même découpage que Python : la tortue avance par petits
               segments, et finit tournée de l'angle parcouru */
            const r = reel(a[0], l, "circle");
            const ext = a[1] ? reel(a[1], l, "circle") : 360;
            const pas = 1 + Math.floor(Math.min(11 + Math.abs(r) / 6, 59) * Math.abs(ext) / 360);
            let w = ext / pas, w2 = w / 2, lg = 2 * r * Math.sin(w2 * Math.PI / 180);
            if (r < 0) { lg = -lg; w = -w; w2 = -w2; }
            tourner(w2);
            for (let k = 0; k < pas; k++) { avancer(lg); tourner(w); }
            tourner(-w2);
            return Nul;
          },
          dot: (a, n, l) => {
            const t = T(), d = a[0] && estNombre(a[0]) ? num(a[0]) : Math.max(t.ep + 4, 2 * t.ep);
            const c = a.length > 1 ? lireCouleur(a.slice(1), l) : t.c;
            rond(lEcran(), ex(t.x), ey(t.y), d / 2, c);
            noter({ k: "d", cx: ex(t.x), cy: ey(t.y), r: d / 2, c: c.slice() });
            return Nul;
          },
          penup: () => { T().bas = false; return Nul; },
          pendown: () => { T().bas = true; return Nul; },
          isdown: () => Bool(T().bas),
          pensize: (a, n, l) => { if (!a.length) return Ent(T().ep); T().ep = reel(a[0], l, "pensize"); return Nul; },
          color: (a, n, l) => {
            if (!a.length) return Tup(T().c.map(Ent));
            const c = lireCouleur(a, l);
            T().c = c; return Nul;
          },
          colormode: (a, n, l) => {
            if (!a.length) return Ent(modeCouleur);
            const m = reel(a[0], l, "colormode");
            if (m !== 1 && m !== 255) throw new ErreurPy("colormode : 1.0 ou 255.", l, "ValueError");
            modeCouleur = m; return Nul;
          },
          position: () => Tup([Flo(T().x), Flo(T().y)]),
          xcor: () => Flo(T().x), ycor: () => Flo(T().y),
          heading: () => Flo(T().cap),
          distance: (a, n, l) => { const [x, y] = xy(a, l, "distance"); return Flo(Math.hypot(T().x - x, T().y - y)); },
          towards: (a, n, l) => {
            const [x, y] = xy(a, l, "towards");
            return Flo(net(((Math.atan2(y - T().y, x - T().x) * 180 / Math.PI) + 360) % 360));
          },
          speed: () => Nul,
          showturtle: () => { T().visible = true; return Nul; },
          hideturtle: () => { T().visible = false; return Nul; },
          isvisible: () => Bool(T().visible),
          write: (a, n, l) => {
            const t = T();
            ecrireTexte(lEcran(), a[0] ? ecrire(a[0]) : "", ex(t.x), ey(t.y) - LETTRES.petit[1], t.c, null, "petit");
            noter({ k: "w", i: lEcran().textes.length - 1 });
            return Nul;
          },
          reset: () => {
            const e = lEcran();
            e.px.fill(255); e.textes = [];
            e.tortue = null; T();
            noter({ k: "z" });
            return Nul;
          },
          clear: () => { const e = lEcran(); e.px.fill(255); e.textes = []; noter({ k: "z" }); return Nul; },
        };
        /* Un dessin fait par un autre module PENDANT que la tortue trace
           (kandinsky, un graphique) ne se rejoue pas : la page montre
           alors le dessin fini, d'un coup, comme avant. */
        for (const k of Object.keys(fn)) {
          const f = fn[k];
          fn[k] = (...a) => { dansTortue++; try { return f(...a); } finally { dansTortue--; } };
        }
        /* les noms courts de Python : fd, bk, rt, lt, pu, pd… */
        Object.assign(fn, {
          fd: fn.forward, bk: fn.backward, back: fn.backward, rt: fn.right, lt: fn.left,
          setpos: fn.goto, setposition: fn.goto, seth: fn.setheading,
          pu: fn.penup, up: fn.penup, pd: fn.pendown, down: fn.pendown,
          width: fn.pensize, pencolor: fn.color, pos: fn.position,
          st: fn.showturtle, ht: fn.hideturtle,
        });
        return fn;
      },

      /* Les graphiques : on empile les tracés, show() les peint tous,
         dans une fenêtre qui s'ajuste aux données. */
      "matplotlib.pyplot": () => {
        const G = { objets: [], axe: null, xlim: null, ylim: null, grille: false, titre: null, k: 0 };
        const CYCLE = [[30, 90, 230], [230, 30, 30], [20, 160, 60], [255, 140, 0], [130, 40, 180], [140, 85, 30]];
        const suivante = () => CYCLE[G.k++ % CYCLE.length];
        const couleurDe = (n, l, defaut) => {
          const c = kw(n, "color", kw(n, "c", null));
          return c ? couleur(c, l) : defaut || suivante();
        };
        const paire = (a, l, f) => {
          if (a.length === 1) { const y = enNombres(a[0], l, f); return [y.map((v, k) => k), y]; }
          const x = enNombres(a[0], l, f), y = enNombres(a[1], l, f);
          if (x.length !== y.length) {
            throw new ErreurPy(f + " : x et y n'ont pas la même taille (" + x.length + " et " + y.length + ").", l, "ValueError");
          }
          return [x, y];
        };
        const rectangles = (xs, hs, larg, bas) => xs.map((x, k) => [x - larg / 2, bas, x + larg / 2, bas + hs[k]]);
        function pasJoli(etendue) {
          const brut = etendue / 6, p = Math.pow(10, Math.floor(Math.log10(brut)));
          const m = brut / p;
          return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
        }
        const graduation = (v, pas) => {
          const d = Math.max(0, -Math.floor(Math.log10(pas) + 1e-9));
          const s = v.toFixed(Math.min(d, 6));
          return s === "-0" || /^-0\.0*$/.test(s) ? s.slice(1) : s;
        };
        function peindreGraphique() {
          const e = lEcran();
          e.px.fill(255); e.textes = []; e.tortue = null;
          const xs = [], ys = [];
          for (const o of G.objets) {
            if (o.k === "rects") for (const r of o.r) { xs.push(r[0], r[2]); ys.push(r[1], r[3]); }
            else if (o.k === "fleche") { xs.push(o.x, o.x + o.dx); ys.push(o.y, o.y + o.dy); }
            else { xs.push(...o.xs); ys.push(...o.ys); }
          }
          const fin = (t) => t.filter((v) => isFinite(v));
          let [x0, x1, y0, y1] = G.axe && Array.isArray(G.axe) ? G.axe : [null, null, null, null];
          const borner = (t, a, b) => {
            const f = fin(t);
            if (a !== null) return [a, b];
            if (!f.length) return [0, 1];
            let lo = Math.min(...f), hi = Math.max(...f);
            if (lo === hi) { lo -= 1; hi += 1; }
            const m = (hi - lo) * 0.05;
            return [lo - m, hi + m];
          };
          [x0, x1] = G.xlim || borner(xs, x0, x1);
          [y0, y1] = G.ylim || borner(ys, y0, y1);
          const L = ECRAN_L - 1, H = ECRAN_H - 1;
          const px = (x) => (x - x0) / (x1 - x0) * L;
          const py = (y) => H - (y - y0) / (y1 - y0) * H;
          const axes = G.axe !== "off";
          const sx = pasJoli(x1 - x0), sy = pasJoli(y1 - y0);
          const ticks = (a, b, s) => { const t = []; for (let v = Math.ceil(a / s) * s; v <= b + s * 1e-9; v += s) t.push(Math.abs(v) < s * 1e-9 ? 0 : v); return t; };
          const tx = ticks(x0, x1, sx), ty = ticks(y0, y1, sy);
          if (axes && G.grille) {
            for (const v of tx) trait(e, px(v), 0, px(v), H, [225, 225, 225], 1);
            for (const v of ty) trait(e, 0, py(v), L, py(v), [225, 225, 225], 1);
          }
          /* les axes passent par 0 quand on le voit, sinon au bord */
          const ax = Math.max(0, Math.min(H, Math.round(py(Math.max(y0, Math.min(y1, 0))))));
          const ay = Math.max(0, Math.min(L, Math.round(px(Math.max(x0, Math.min(x1, 0))))));
          const gris = [70, 70, 70];
          if (axes) { trait(e, 0, ax, L, ax, gris, 1); trait(e, ay, 0, ay, H, gris, 1); }
          for (const o of G.objets) {
            if (o.k === "ligne") {
              for (let k = 1; k < o.xs.length; k++) {
                if (isFinite(o.ys[k - 1]) && isFinite(o.ys[k])) trait(e, px(o.xs[k - 1]), py(o.ys[k - 1]), px(o.xs[k]), py(o.ys[k]), o.c, o.ep);
              }
              if (o.marque) o.xs.forEach((x, k) => rond(e, px(x), py(o.ys[k]), 2, o.c));
            } else if (o.k === "points") {
              o.xs.forEach((x, k) => rond(e, px(x), py(o.ys[k]), 2, o.c));
            } else if (o.k === "rects") {
              for (const r of o.r) {
                const a = px(r[0]), b = px(r[2]), c = py(r[1]), d = py(r[3]);
                pave(e, Math.min(a, b), Math.min(c, d), Math.max(1, Math.abs(b - a)), Math.max(1, Math.abs(d - c)), o.c);
              }
            } else if (o.k === "fleche") {
              const xa = px(o.x), ya = py(o.y), xb = px(o.x + o.dx), yb = py(o.y + o.dy);
              trait(e, xa, ya, xb, yb, o.c, 1);
              const ang = Math.atan2(yb - ya, xb - xa);
              for (const s of [-1, 1]) trait(e, xb, yb, xb - 7 * Math.cos(ang + s * 0.45), yb - 7 * Math.sin(ang + s * 0.45), o.c, 1);
            }
          }
          if (axes) {
            const [cw, ch] = LETTRES.petit;
            for (const v of tx) {
              const x = Math.round(px(v));
              trait(e, x, ax - 2, x, ax + 2, gris, 1);
              if (v === 0 && ay === x) continue;
              const s = graduation(v, sx);
              const lx = Math.max(0, Math.min(ECRAN_L - s.length * cw, x - s.length * cw / 2));
              ecrireTexte(e, s, lx, ax + 4 + ch > ECRAN_H ? ax - 4 - ch : ax + 4, gris, null, "petit");
            }
            for (const v of ty) {
              const y = Math.round(py(v));
              trait(e, ay - 2, y, ay + 2, y, gris, 1);
              if (v === 0) continue;
              const s = graduation(v, sy);
              const lx = ay - 4 - s.length * cw < 0 ? ay + 5 : ay - 4 - s.length * cw;
              ecrireTexte(e, s, lx, Math.max(0, Math.min(ECRAN_H - ch, y - ch / 2)), gris, null, "petit");
            }
          }
          for (const o of G.objets) {
            if (o.k === "texte") ecrireTexte(e, o.s, px(o.xs[0]), py(o.ys[0]) - LETTRES.petit[1], o.c, null, "petit");
          }
          if (G.titre) {
            const w = [...G.titre].length * LETTRES.petit[0];
            ecrireTexte(e, G.titre, Math.max(0, (ECRAN_L - w) / 2), 2, [0, 0, 0], null, "petit");
          }
        }
        const vider = () => { G.objets = []; G.axe = null; G.xlim = null; G.ylim = null; G.grille = false; G.titre = null; G.k = 0; };
        return {
          plot: (a, n, l) => {
            let fmt = "";
            if (a.length && a[a.length - 1].t === "str") { fmt = a[a.length - 1].v; a = a.slice(0, -1); }
            if (!a.length) throw new ErreurPy("plot(x, y) : il manque les valeurs.", l, "TypeError");
            const [xs, ys] = paire(a, l, "plot");
            const lettre = /[bgrcmykw]/.exec(fmt);
            const marque = /[o.+x*s^]/.test(fmt);
            const ligne = /-|:/.test(fmt) || !marque;
            const c = lettre ? NOMS_COULEURS[lettre[0]].slice() : couleurDe(n, l);
            G.objets.push({ k: ligne ? "ligne" : "points", xs, ys, c, ep: num(kw(n, "linewidth", Ent(1))), marque: ligne && marque });
            return Nul;
          },
          scatter: (a, n, l) => {
            const [xs, ys] = paire(a, l, "scatter");
            G.objets.push({ k: "points", xs, ys, c: couleurDe(n, l) });
            return Nul;
          },
          bar: (a, n, l) => {
            const xs = enNombres(a[0], l, "bar");
            let hs = enNombres(a[1], l, "bar");
            if (hs.length === 1 && xs.length > 1) hs = xs.map(() => hs[0]);
            const larg = num(a[2] || kw(n, "width", Flo(0.8)));
            const bas = num(kw(n, "bottom", Ent(0)));
            G.objets.push({ k: "rects", r: rectangles(xs, hs, larg, bas), c: couleurDe(n, l) });
            return Nul;
          },
          hist: (a, n, l) => {
            const t = videInterdit(enNombres(a[0], l, "hist"), l, "hist");
            const b = a[1] || kw(n, "bins", Ent(10));
            let bords;
            if (estNombre(b)) {
              const k = Math.max(1, Math.round(num(b)));
              let lo = Math.min(...t), hi = Math.max(...t);
              if (lo === hi) { lo -= 0.5; hi += 0.5; }
              bords = Array.from({ length: k + 1 }, (_, i) => lo + (hi - lo) * i / k);
            } else bords = enNombres(b, l, "hist");
            const effectifs = bords.slice(1).map(() => 0);
            for (const v of t) {
              for (let i = 0; i < effectifs.length; i++) {
                const der = i === effectifs.length - 1;
                if (v >= bords[i] && (v < bords[i + 1] || (der && v === bords[i + 1]))) { effectifs[i]++; break; }
              }
            }
            G.objets.push({ k: "rects", r: effectifs.map((h, i) => [bords[i], 0, bords[i + 1], h]), c: couleurDe(n, l) });
            return Tup([Lst(effectifs.map(Flo)), Lst(bords.map(Flo))]);
          },
          arrow: (a, n, l) => {
            const [x, y, dx, dy] = a.slice(0, 4).map((v) => reel(v, l, "arrow"));
            G.objets.push({ k: "fleche", x, y, dx, dy, c: couleurDe(n, l, [0, 0, 0]) });
            return Nul;
          },
          text: (a, n, l) => {
            G.objets.push({ k: "texte", xs: [reel(a[0], l, "text")], ys: [reel(a[1], l, "text")], s: ecrire(a[2]), c: couleurDe(n, l, [0, 0, 0]) });
            return Nul;
          },
          axis: (a, n, l) => {
            if (!a.length) return Nul;
            if (a[0].t === "str") {
              const m = a[0].v;
              if (m === "off") G.axe = "off";
              else if (m === "on" || m === "auto") G.axe = null;
              return Nul;
            }
            const t = enNombres(a[0], l, "axis");
            if (t.length !== 4) throw new ErreurPy("axis([xmin, xmax, ymin, ymax]) : quatre nombres.", l, "ValueError");
            G.axe = t; return Nul;
          },
          xlim: (a, n, l) => { G.xlim = a.length === 1 ? enNombres(a[0], l, "xlim") : [reel(a[0], l, "xlim"), reel(a[1], l, "xlim")]; return Nul; },
          ylim: (a, n, l) => { G.ylim = a.length === 1 ? enNombres(a[0], l, "ylim") : [reel(a[0], l, "ylim"), reel(a[1], l, "ylim")]; return Nul; },
          grid: (a) => { G.grille = a.length ? vrai(a[0]) : !G.grille; return Nul; },
          title: (a) => { G.titre = a[0] ? ecrire(a[0]) : null; return Nul; },
          xlabel: () => Nul, ylabel: () => Nul, legend: () => Nul, figure: () => Nul,
          show: () => { peindreGraphique(); vider(); return Nul; },
          clf: () => { vider(); return Nul; }, cla: () => { vider(); return Nul; },
        };
      },
      matplotlib: () => ({ pyplot: module("matplotlib.pyplot", 0) }),

      numpy: () => {
        const tab1 = (a, l, f) => versTab(a, l, f);
        const np = {
          pi: Flo(Math.PI), e: Flo(Math.E), inf: Flo(Infinity), nan: Flo(NaN),
          array: (a, n, l) => {
            if (!a.length) throw new ErreurPy("array() attend une liste.", l, "TypeError");
            return versTab(a[0], l, "array");
          },
          zeros: (a, n, l) => remplir(formeDe(a[0], l), 0),
          ones: (a, n, l) => remplir(formeDe(a[0], l), 1),
          empty: (a, n, l) => remplir(formeDe(a[0], l), 0),
          full: (a, n, l) => remplir(formeDe(a[0], l), reel(a[1], l, "full")),
          eye: (a, n, l) => {
            const k = entierPy(a[0], l, "eye"), v = new Array(k * k).fill(0);
            for (let i = 0; i < k; i++) v[i * k + i] = 1;
            return Tab(v, [k, k]);
          },
          arange: (a, n, l) => {
            let d = 0, f, p = 1;
            if (a.length === 1) f = reel(a[0], l, "arange");
            else { d = reel(a[0], l, "arange"); f = reel(a[1], l, "arange"); if (a[2]) p = reel(a[2], l, "arange"); }
            if (p === 0) throw new ErreurPy("arange : le pas ne peut pas valoir 0.", l, "ValueError");
            const k = Math.max(0, Math.ceil((f - d) / p));
            if (k > 100000) throw new ErreurPy("arange : plus de 100 000 valeurs, c'est trop ici.", l, "ValueError");
            return Tab(Array.from({ length: k }, (_, i) => d + i * p));
          },
          linspace: (a, n, l) => {
            const d = reel(a[0], l, "linspace"), f = reel(a[1], l, "linspace");
            const k = entierPy(a[2] || kw(n, "num", Ent(50)), l, "linspace");
            const bout = vrai(kw(n, "endpoint", Bool(true)));
            if (k < 0 || k > 100000) throw new ErreurPy("linspace : de 0 à 100 000 valeurs.", l, "ValueError");
            if (k === 1) return Tab([d]);
            const pas = (f - d) / (bout ? k - 1 : k);
            return Tab(Array.from({ length: k }, (_, i) => (bout && i === k - 1 ? f : d + i * pas)));
          },
          sqrt: parCase("sqrt", Math.sqrt), exp: parCase("exp", Math.exp),
          log: parCase("log", Math.log), log10: parCase("log10", Math.log10), log2: parCase("log2", Math.log2),
          sin: parCase("sin", Math.sin), cos: parCase("cos", Math.cos), tan: parCase("tan", Math.tan),
          arcsin: parCase("arcsin", Math.asin), arccos: parCase("arccos", Math.acos), arctan: parCase("arctan", Math.atan),
          sinh: parCase("sinh", Math.sinh), cosh: parCase("cosh", Math.cosh), tanh: parCase("tanh", Math.tanh),
          floor: parCase("floor", Math.floor), ceil: parCase("ceil", Math.ceil), trunc: parCase("trunc", Math.trunc),
          abs: parCase("abs", Math.abs), fabs: parCase("fabs", Math.abs),
          degrees: parCase("degrees", (x) => x * 180 / Math.PI), radians: parCase("radians", (x) => x * Math.PI / 180),
          around: (a, n, l) => {
            const d = num(a[1] || kw(n, "decimals", Ent(0)));
            return parCase("around", (x) => arrondiPair(x, d))([a[0]], n, l);
          },
          sum: (a, n, l) => reduire(tab1(a[0], l, "sum"), n, l, somme),
          mean: (a, n, l) => reduire(tab1(a[0], l, "mean"), n, l, (t) => moyenne(videInterdit(t, l, "mean"))),
          std: (a, n, l) => reduire(tab1(a[0], l, "std"), n, l, ecartType(num(kw(n, "ddof", Ent(0))))),
          median: (a, n, l) => Flo(mediane(videInterdit(tab1(a[0], l, "median").v, l, "median"))),
          min: (a, n, l) => reduire(tab1(a[0], l, "min"), n, l, (t) => Math.min(...videInterdit(t, l, "min"))),
          max: (a, n, l) => reduire(tab1(a[0], l, "max"), n, l, (t) => Math.max(...videInterdit(t, l, "max"))),
          argmin: (a, n, l) => { const t = videInterdit(tab1(a[0], l, "argmin").v, l, "argmin"); return Ent(t.indexOf(Math.min(...t))); },
          argmax: (a, n, l) => { const t = videInterdit(tab1(a[0], l, "argmax").v, l, "argmax"); return Ent(t.indexOf(Math.max(...t))); },
          sort: (a, n, l) => { const A = tab1(a[0], l, "sort"); A.v.sort((p, q) => p - q); return A; },
          cumsum: (a, n, l) => { let s = 0; return Tab(tab1(a[0], l, "cumsum").v.map((x) => (s += x))); },
          diff: (a, n, l) => { const t = tab1(a[0], l, "diff").v; return Tab(t.slice(1).map((x, k) => x - t[k])); },
          prod: (a, n, l) => Flo(tab1(a[0], l, "prod").v.reduce((p, q) => p * q, 1)),
          dot: (a, n, l) => produit(a[0], a[1], l),
          cross: (a, n, l) => {
            const u = enNombres(a[0], l, "cross"), v = enNombres(a[1], l, "cross");
            if (u.length !== 3 || v.length !== 3) throw new ErreurPy("cross() veut deux vecteurs de 3 nombres.", l, "ValueError");
            return Tab([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
          },
          transpose: (a, n, l) => transposer(tab1(a[0], l, "transpose")),
          reshape: (a, n, l) => reformer(tab1(a[0], l, "reshape"), a[1], l),
          concatenate: (a, n, l) => Tab([].concat(...elements(a[0], l).map((x) => enNombres(x, l, "concatenate")))),
          clip: (a, n, l) => {
            const lo = reel(a[1], l, "clip"), hi = reel(a[2], l, "clip");
            return parCase("clip", (x) => Math.min(hi, Math.max(lo, x)))([a[0]], n, l);
          },
          where: (a, n, l) => {
            const c = tab1(a[0], l, "where");
            const al1 = aligner(c, a[1], l), al2 = aligner(c, a[2], l);
            return Tab(c.v.map((x, k) => (x ? al1.y(k) : al2.y(k))), c.forme.slice());
          },
          polyfit: (a, n, l) => {
            const xs = enNombres(a[0], l, "polyfit"), ys = enNombres(a[1], l, "polyfit");
            const d = entierPy(a[2], l, "polyfit"), m = d + 1;
            if (xs.length !== ys.length) throw new ErreurPy("polyfit : x et y n'ont pas la même taille.", l, "ValueError");
            if (xs.length < m) throw new ErreurPy("polyfit : il faut au moins " + m + " points pour le degré " + d + ".", l, "ValueError");
            /* moindres carrés : (ᵗA·A)·c = ᵗA·y, puis Gauss */
            const M = new Array(m * m).fill(0), B = new Array(m).fill(0);
            for (let k = 0; k < xs.length; k++) {
              const p = Array.from({ length: m }, (_, i) => Math.pow(xs[k], d - i));
              for (let i = 0; i < m; i++) {
                B[i] += p[i] * ys[k];
                for (let j = 0; j < m; j++) M[i * m + j] += p[i] * p[j];
              }
            }
            const r = gauss(M, m, B, l);
            if (!r.b) throw new ErreurPy("polyfit : les x ne suffisent pas pour ce degré.", l, "ValueError");
            return Tab(r.b);
          },
          polyval: (a, n, l) => {
            const p = enNombres(a[0], l, "polyval");
            const ev = (x) => p.reduce((s, c) => s * x + c, 0);
            return parCase("polyval", ev)([a[1]], n, l);
          },
          trapz: (a, n, l) => {
            const y = enNombres(a[0], l, "trapz");
            const x = a[1] ? enNombres(a[1], l, "trapz") : null;
            const dx = num(kw(n, "dx", Flo(1)));
            let s = 0;
            for (let k = 1; k < y.length; k++) s += (x ? x[k] - x[k - 1] : dx) * (y[k] + y[k - 1]) / 2;
            return Flo(s);
          },
          interp: (a, n, l) => {
            const xp = enNombres(a[1], l, "interp"), fp = enNombres(a[2], l, "interp");
            const f = (x) => {
              if (x <= xp[0]) return fp[0];
              if (x >= xp[xp.length - 1]) return fp[fp.length - 1];
              let k = 1;
              while (xp[k] < x) k++;
              return fp[k - 1] + (fp[k] - fp[k - 1]) * (x - xp[k - 1]) / (xp[k] - xp[k - 1]);
            };
            return parCase("interp", f)([a[0]], n, l);
          },
          size: (a, n, l) => Ent(tab1(a[0], l, "size").v.length),
          shape: (a, n, l) => Tup(tab1(a[0], l, "shape").forme.map(Ent)),
          linalg: {
            t: "module", nom: "numpy.linalg", attrs: {
              det: natif("det", (a, n, l) => { const A = carree(a[0], l, "det"); return Flo(gauss(A.v, A.forme[0], null, l).det); }),
              inv: natif("inv", (a, n, l) => {
                const A = carree(a[0], l, "inv"), k = A.forme[0];
                const I = new Array(k * k).fill(0);
                for (let i = 0; i < k; i++) I[i * k + i] = 1;
                const r = gauss(A.v, k, I, l);
                if (!r.b) throw new ErreurPy("inv : la matrice n'est pas inversible (déterminant nul).", l, "ValueError");
                return Tab(r.b, [k, k]);
              }),
              solve: natif("solve", (a, n, l) => {
                const A = carree(a[0], l, "solve"), b = enNombres(a[1], l, "solve");
                const r = gauss(A.v, A.forme[0], b, l);
                if (!r.b) throw new ErreurPy("solve : le système n'a pas une solution unique.", l, "ValueError");
                return Tab(r.b);
              }),
              norm: natif("norm", (a, n, l) => Flo(Math.sqrt(somme(enNombres(a[0], l, "norm").map((x) => x * x))))),
            },
          },
        };
        np.amin = np.min; np.amax = np.max; np.absolute = np.abs; np.round = np.around; np.trapezoid = np.trapz;
        return np;
      },
      ulab: () => ({ numpy: module("numpy", 0) }),
    };
    Object.assign(FABRIQUES, FABRIQUES_DESSIN);

    function extremum(args, l, quoi, nommes) {
      let el = args;
      if (args.length === 1) el = elements(args[0], l);
      if (!el.length) {
        if (nommes && nommes.default !== undefined) return nommes.default;
        throw new ErreurPy(quoi + "() sur une suite vide.", l, "ValueError");
      }
      /* « max(eleves, key=lambda e: e.note) » : on compare les CLÉS, on
         rend l'élément. À égalité, le premier rencontré gagne. */
      if (nommes && nommes.key && nommes.key.t !== "none") {
        let best = el[0], cb = appeler(nommes.key, [el[0]], Object.create(null), l);
        for (const x of el.slice(1)) {
          const c = appeler(nommes.key, [x], Object.create(null), l);
          if (vrai(comparer(quoi === "min" ? "<" : ">", c, cb, l))) { best = x; cb = c; }
        }
        return best;
      }
      if (el.some((x) => x.t === "objet" || x.t === "tuple" || x.t === "list")) {
        let best = el[0];
        for (const x of el.slice(1)) if (vrai(comparer(quoi === "min" ? "<" : ">", x, best, l))) best = x;
        return best;
      }
      let best = el[0];
      for (const x of el) {
        if (!estNombre(x) && x.t !== "str") {
          throw new ErreurPy(quoi + "() ne compare pas des " + typeNom(x) + ".", l);
        }
        const a = x.t === "str" ? x.v : num(x), b = best.t === "str" ? best.v : num(best);
        if (quoi === "min" ? a < b : a > b) best = x;
      }
      return best;
    }
    function trier(tab, l) {
      const tousTextes = tab.every((x) => x.t === "str");
      const tousNombres = tab.every(estNombre);
      /* Les suites se trient entre elles, élément par élément : c'est ce
         qui permet de trier une liste de tuples — « trier par note, puis
         par nom » sans écrire de clé de tri. */
      const toutesSuites = tab.length > 0
        && tab.every((x) => x.t === "tuple" || x.t === "list");
      if (!tousTextes && !tousNombres && !toutesSuites) {
        throw new ErreurPy("On ne trie pas une suite qui mélange les types.", l,
          "TypeError");
      }
      if (toutesSuites) {
        tab.sort((a, b) => vrai(comparer("<", a, b, l)) ? -1
                         : vrai(comparer("<", b, a, l)) ? 1 : 0);
        return tab;
      }
      tab.sort((a, b) => tousTextes ? (a.v < b.v ? -1 : a.v > b.v ? 1 : 0)
                                    : num(a) - num(b));
      return tab;
    }
    /* Le tri avec « key= » et « reverse= ». Le tri de JavaScript est
       stable, comme celui de Python : à clé égale, l'ordre de départ
       reste — et « reverse=True » le garde aussi, il ne retourne pas
       la liste triée (ce qui inverserait les égalités). */
    function trierAvec(tab, nommes, l) {
      const cle = nommes && nommes.key && nommes.key.t !== "none" ? nommes.key : null;
      const inverse = !!(nommes && nommes.reverse && vrai(nommes.reverse));
      if (!cle && !inverse && !tab.some((x) => x.t === "objet")) return trier(tab, l);
      const cles = cle ? tab.map((x) => appeler(cle, [x], Object.create(null), l)) : tab.slice();
      if (!cle && !tab.some((x) => x.t === "objet")) trier(cles.slice(), l);   /* même contrôle des types */
      const rang = tab.map((_, k) => k);
      rang.sort((i, j) => {
        const c = vrai(comparer("<", cles[i], cles[j], l)) ? -1
                : vrai(comparer("<", cles[j], cles[i], l)) ? 1 : 0;
        return inverse ? -c : c;
      });
      const out = rang.map((k) => tab[k]);
      for (let k = 0; k < out.length; k++) tab[k] = out[k];
      return tab;
    }

    /* Les méthodes des chaînes et des listes — celles du cours. */
    function methode(cible, nom, args, l, nommes) {
      if (cible.t === "generateur") {
        if (nom === "__next__") return NATIVES.next([cible], l);
        if (nom === "__iter__") return cible;
        if (nom === "send") {
          if (!cible.demarre && args[0] && args[0].t !== "none") {
            throw new ErreurPy("send() : le premier envoi doit être None (ou next()), le générateur "
              + "n'a pas encore atteint de yield.", l, "TypeError",
              "can't send non-None value to a just-started generator");
          }
          const v = avancer(cible, args[0], l);
          if (v === null) throw new ErreurPy("send() : le générateur est terminé.", l, "StopIteration", "");
          return v;
        }
        if (nom === "close") {
          if (!cible.fini && cible.it.return) { try { cible.it.return(); } catch (e) { /* rien */ } }
          cible.fini = true;
          return Nul;
        }
        throw new ErreurPy("Un générateur n'a pas de méthode « " + nom + " ».", l, "AttributeError",
          "'generator' object has no attribute '" + nom + "'");
      }
      /* « math.sqrt(2) » : la fonction rangée dans le module */
      if (cible.t === "module" || cible.t === "ndarray") return appeler(attribut(cible, nom, l), args, nommes || {}, l);
      /* JaziraCircuit : int.from_bytes(b, "big"), n.to_bytes(2, "big"), bytes.fromhex("01ff"). */
      if (cible.t === "native" && cible.nom === "int" && nom === "from_bytes") {
        const b = elements(args[0], l).map((x) => octet(x, l));
        if (args[1] && args[1].v === "little") b.reverse();
        let r = 0n; for (const x of b) r = r * 256n + BigInt(x);
        const signe = args[2] || (nommes && nommes.signed);
        if (signe && vrai(signe) && b.length && b[0] > 127) r -= 1n << BigInt(8 * b.length);
        return Ent(Number(r));
      }
      if (nom === "to_bytes" && (cible.t === "int" || (cible.t === "native" && cible.nom === "int"))) {
        const [v, n, ordre] = cible.t === "int" ? [cible].concat(args) : args, t = n ? num(n) : 1, out = [];
        const signe = nommes && nommes.signed && vrai(nommes.signed), m = 1n << BigInt(8 * t);
        if (num(v) < 0 && !signe || BigInt(num(v)) >= m) throw new ErreurPy(num(v) + " ne tient pas dans " + t + " octet(s).", l, "OverflowError", "int too big to convert");
        let x = BigInt(num(v)); if (x < 0n) x += m;
        for (let k = 0; k < t; k++) { out.push(Number(x & 255n)); x >>= 8n; }
        return Oct(ordre && ordre.v === "little" ? out : out.reverse());
      }
      if (cible.t === "native" && (cible.nom === "bytes" || cible.nom === "bytearray") && nom === "fromhex") {
        const s = args[0].v.replace(/\s/g, "");
        if (s.length % 2 || /[^0-9a-f]/i.test(s)) throw new ErreurPy("fromhex() veut des paires de chiffres hexadécimaux.", l, "ValueError");
        return Oct((s.match(/../g) || []).map((x) => parseInt(x, 16)), cible.nom === "bytearray");
      }
      if ((cible.t === "complex" || estNombre(cible)) && nom === "conjugate")
        return cible.t === "complex" ? Cpx(cible.re, -cible.im) : cible;
      if (cible.t === "bytes") return methodeOctets(cible, nom, args, l, nommes);
      if (cible.t === "str") {
        const s = cible.v;
        /* Le caractère de remplissage, et la largeur : ljust, rjust,
           center. Ce sont elles qui alignent les colonnes d'un tableau
           affiché en console, comme un menu numéroté. */
        const largeur = () => {
          if (!args.length || !estNombre(args[0])) {
            throw new ErreurPy(nom + "() veut une largeur entière.", l, "TypeError");
          }
          return num(args[0]);
        };
        const remplir = () => {
          if (args.length < 2) return " ";
          if (args[1].t !== "str" || [...args[1].v].length !== 1) {
            throw new ErreurPy(nom + "() : le caractère de remplissage doit être UN "
              + "caractère.", l, "TypeError");
          }
          return args[1].v;
        };
        /* strip(), lstrip(), rstrip() : les espaces, ou les caractères
           donnés — « "**titre**".strip("*") ». */
        const ote = (cote) => {
          const jeu = args.length && args[0].t === "str" ? args[0].v : null;
          const garde = (c) => (jeu === null ? !/\s/.test(c) : jeu.indexOf(c) < 0);
          const t = [...s];
          let a = 0, b = t.length;
          if (cote !== "d") while (a < b && !garde(t[a])) a++;
          if (cote !== "g") while (b > a && !garde(t[b - 1])) b--;
          return Str(t.slice(a, b).join(""));
        };
        switch (nom) {
          case "encode": return Oct(utf8Octets(s)); /* JaziraCircuit */
          case "upper": return Str(s.toUpperCase());
          case "lower": return Str(s.toLowerCase());
          case "strip": return ote("");
          case "lstrip": return ote("g");
          case "rstrip": return ote("d");
          case "ljust": { const n = largeur(); return Str(s + remplir().repeat(Math.max(0, n - [...s].length))); }
          case "rjust": { const n = largeur(); return Str(remplir().repeat(Math.max(0, n - [...s].length)) + s); }
          /* center() : le surplus impair va À GAUCHE quand la largeur
             est impaire, à droite sinon — la règle exacte de CPython. */
          case "center": {
            const n = largeur(), c = remplir(), marge = n - [...s].length;
            if (marge <= 0) return Str(s);
            const g = Math.floor(marge / 2) + (marge & n & 1);
            return Str(c.repeat(g) + s + c.repeat(marge - g));
          }
          case "zfill": {
            const n = largeur(), signe = /^[+-]/.test(s) ? s[0] : "";
            const corps = signe ? s.slice(1) : s;
            return Str(signe + "0".repeat(Math.max(0, n - s.length)) + corps);
          }
          case "title":
            return Str(s.replace(/[A-Za-zÀ-ɏ]+/g, (m) => m[0].toUpperCase() + m.slice(1).toLowerCase()));
          case "swapcase":
            return Str([...s].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join(""));
          case "isupper": return Bool(/[A-ZÀ-Þ]/.test(s) && s === s.toUpperCase());
          case "islower": return Bool(/[a-zß-ÿ]/.test(s) && s === s.toLowerCase());
          case "isalnum": return Bool(/^[0-9A-Za-zÀ-ɏ]+$/.test(s));
          case "isspace": return Bool(/^\s+$/.test(s));
          case "isnumeric": case "isdecimal": return Bool(/^[0-9]+$/.test(s));
          case "rfind": return Ent(s.lastIndexOf(args[0].v));
          case "index": case "rindex": {
            const k = nom === "index" ? s.indexOf(args[0].v) : s.lastIndexOf(args[0].v);
            if (k < 0) throw new ErreurPy(nom + "() : « " + args[0].v + " » n'est pas dans le "
              + "texte. Pour un -1 au lieu d'une erreur : find().", l, "ValueError");
            return Ent(k);
          }
          case "splitlines": return Lst(s.split(/\r?\n/).filter((p, k, t) => k < t.length - 1 || p !== "").map(Str));
          case "partition": {
            const k = s.indexOf(args[0].v);
            return k < 0 ? Tup([Str(s), Str(""), Str("")])
              : Tup([Str(s.slice(0, k)), Str(args[0].v), Str(s.slice(k + args[0].v.length))]);
          }
          /* "{} a {} ans".format(nom, age) — l'écriture d'avant les
             f-chaînes, encore partout dans les exemples. Mêmes formats. */
          case "format": {
            let auto = 0;
            const sortie = s.replace(/\{\{|\}\}|\{([^{}]*)\}/g, (tout, dedans) => {
              if (tout === "{{") return "{";
              if (tout === "}}") return "}";
              const k = dedans.indexOf(":");
              const champ = k < 0 ? dedans : dedans.slice(0, k);
              const spec = k < 0 ? "" : dedans.slice(k + 1);
              let v;
              if (champ === "") v = args[auto++];
              else if (/^\d+$/.test(champ)) v = args[+champ];
              else {
                const [base, ...suite] = champ.split(".");
                v = nommes && nommes[base];
                for (const a of suite) if (v !== undefined) v = attribut(v, a, l);
              }
              if (v === undefined) {
                throw new ErreurPy("format() : rien pour remplir « {" + dedans + "} ».", l,
                  champ === "" || /^\d+$/.test(champ) ? "IndexError" : "KeyError");
              }
              return spec ? formater(v, spec, l) : ecrire(v);
            });
            return Str(sortie);
          }
          case "split": {
            const sep = args.length && args[0].t !== "none" ? args[0].v : null;
            const max = args.length > 1 ? num(args[1]) : -1;
            let morceaux = (sep === null ? s.trim().split(/\s+/) : s.split(sep))
              .filter((p, k, t) => sep !== null || p !== "" || t.length === 1);
            if (max >= 0 && morceaux.length > max + 1) {
              const joint = sep === null ? " " : sep;
              morceaux = morceaux.slice(0, max).concat([morceaux.slice(max).join(joint)]);
            }
            return Lst(morceaux.map(Str));
          }
          case "join": {
            if (!args.length || args[0].t !== "list") {
              throw new ErreurPy("join() veut une liste.", l);
            }
            for (const e of args[0].v) {
              if (e.t !== "str") {
                throw new ErreurPy("join() : la liste doit ne contenir que des chaînes.", l);
              }
            }
            return Str(args[0].v.map((e) => e.v).join(s));
          }
          case "replace": return Str(s.split(args[0].v).join(args[1].v));
          case "find": return Ent(s.indexOf(args[0].v));
          case "count": return Ent(args[0].v === "" ? s.length + 1
            : s.split(args[0].v).length - 1);
          case "startswith": return Bool(s.startsWith(args[0].v));
          case "endswith": return Bool(s.endsWith(args[0].v));
          case "isdigit": return Bool(/^[0-9]+$/.test(s));
          case "isalpha": return Bool(/^[A-Za-zÀ-ɏ]+$/.test(s));
          case "capitalize": return Str(s.charAt(0).toUpperCase() + s.slice(1).toLowerCase());
        }
      }
      if (cible.t === "list") {
        const t = cible.v;
        switch (nom) {
          case "append": t.push(args[0]); return Nul;
          case "pop": {
            if (!t.length) throw new ErreurPy("pop() sur une liste vide.", l, "IndexError",
              "pop from empty list");
            const k = args.length ? num(args[0]) : t.length - 1;
            if (k < 0 || k >= t.length) throw new ErreurPy("pop(" + k + ") : hors de la "
              + "liste.", l, "IndexError", "pop index out of range");
            return t.splice(k, 1)[0];
          }
          case "insert": t.splice(num(args[0]), 0, args[1]); return Nul;
          case "remove": {
            const k = t.findIndex((x) => egal(x, args[0]));
            if (k < 0) throw new ErreurPy("remove() : cette valeur n'est pas dans la "
              + "liste.", l, "ValueError");
            t.splice(k, 1); return Nul;
          }
          case "index": {
            const k = t.findIndex((x) => egal(x, args[0]));
            if (k < 0) throw new ErreurPy("index() : cette valeur n'est pas dans la liste.", l);
            return Ent(k);
          }
          case "count": return Ent(t.filter((x) => egal(x, args[0])).length);
          case "sort": trierAvec(t, nommes, l); return Nul;
          case "reverse": t.reverse(); return Nul;
          case "clear": t.length = 0; return Nul;
          case "copy": return Lst(t.slice());
          case "extend": {
            if (!args.length) throw new ErreurPy("extend() veut une suite.", l);
            for (const e of elements(args[0], l)) t.push(e);
            return Nul;
          }
        }
      }
      /* ── Le TUPLE ──
         Deux méthodes seulement, et c'est tout l'intérêt du tuple : il
         ne se modifie pas. append, remove, sort n'existent PAS, et
         le message le dit en nommant le remplacement — parce que
         modifier un élément d'un tuple n'a pas d'autre réponse que
         celle-là. */
      if (cible.t === "tuple") {
        const t2 = cible.v;
        switch (nom) {
          case "count": return Ent(t2.filter((x) => egal(x, args[0])).length);
          case "index": {
            const k = t2.findIndex((x) => egal(x, args[0]));
            if (k < 0) throw new ErreurPy("index() : cette valeur n'est pas dans le "
              + "tuple.", l, "ValueError");
            return Ent(k);
          }
          case "append": case "remove": case "insert": case "pop":
          case "sort": case "clear": case "extend": case "reverse":
            throw new ErreurPy("Un tuple ne se modifie pas : « " + nom + "() » "
              + "n'existe pas sur un tuple. Pour le changer, on en fabrique un "
              + "NOUVEAU, par exemple « t = t[:2] + (\"CentOS\",) + t[3:] », ou "
              + "l'on prend une liste à la place.", l, "AttributeError");
        }
      }
      /* ── L'ENSEMBLE ── */
      if (cible.t === "set") {
        const m = cible.m;
        const autre = (k) => {
          if (!args.length) throw new ErreurPy(nom + "() veut un argument.", l);
          if (args[k === undefined ? 0 : k].t !== "set") {
            throw new ErreurPy(nom + "() veut un autre ensemble.", l, "TypeError");
          }
          return args[k === undefined ? 0 : k].m;
        };
        switch (nom) {
          case "add": ensAjouter(cible, empreinte(args[0], l), args[0]); return Nul;
          case "remove": {
            const e = empreinte(args[0], l);
            if (!m.has(e)) throw new ErreurPy("remove() : " + repr(args[0])
              + " n'est pas dans l'ensemble. Pour ne pas lever d'erreur : "
              + ".discard().", l, "KeyError", repr(args[0]));
            ensRetirer(cible, e); return Nul;
          }
          /* discard() retire un élément SANS PROVOQUER D'ERREUR s'il
             manque. C'est toute la différence avec remove(). */
          case "discard": ensRetirer(cible, empreinte(args[0], l)); return Nul;
          case "pop": {
            if (!m.size) throw new ErreurPy("pop() sur un ensemble vide.", l, "KeyError",
              "'pop from an empty set'");
            const cp = cpDe(cible);
            if (cp && cp.used === m.size) {
              /* set_pop : la première case pleine à partir du « doigt ». */
              let j = cp.finger & cp.mask;
              while (!cp.slots[j] || cp.slots[j] === EFFACEE) { j++; if (j > cp.mask) j = 0; }
              const e = cp.slots[j];
              cp.slots[j] = EFFACEE; cp.used--; cp.finger = j + 1;
              const v = m.get(e.k); m.delete(e.k); return v;
            }
            const c = m.keys().next().value;
            const v = m.get(c); m.delete(c); return v;
          }
          case "clear": m.clear(); cible.cp = "seq"; return Nul;
          case "copy": return ensCopie(cible);
          case "union": autre(); return operationEns("|", cible, args[0]);
          case "intersection": autre(); return operationEns("&", cible, args[0]);
          case "difference": autre(); return operationEns("-", cible, args[0]);
          case "symmetric_difference": autre(); return operationEns("^", cible, args[0]);
          case "issubset": {
            const o = autre();
            for (const k of m.keys()) if (!o.has(k)) return Bool(false);
            return Bool(true);
          }
          case "issuperset": {
            const o = autre();
            for (const k of o.keys()) if (!m.has(k)) return Bool(false);
            return Bool(true);
          }
          case "isdisjoint": {
            const o = autre();
            for (const k of m.keys()) if (o.has(k)) return Bool(false);
            return Bool(true);
          }
          case "update": {
            if (args[0] && args[0].t === "set") {
              const cp = cpDe(cible), co = cpDe(args[0]);
              for (const [k, v] of args[0].m) m.set(k, v);
              if (cp && co) cpFusionner(cp, co); else cible.cp = null;
              return Nul;
            }
            for (const e of elements(args[0], l)) ensAjouter(cible, empreinte(e, l), e);
            return Nul;
          }
        }
      }
      /* ── Le FICHIER ──
         Attention au nom : « nom » est celui de la MÉTHODE appelée, et
         « cible.nom » celui du fichier. Les confondre est la première
         chose qui casse ici. */
      if (cible.t === "fichier") {
        const f = cible.nom;
        const exige = () => {
          if (!cible.ouvert) {
            throw new ErreurPy("Ce fichier est fermé : « " + nom + "() » après "
              + "close() n'est pas possible.", l, "ValueError");
          }
        };
        const contenu = () => (disque[f] === undefined ? "" : disque[f]);
        switch (nom) {
          case "read": {
            exige();
            if (cible.mode !== "r") {
              throw new ErreurPy("Ce fichier est ouvert en écriture : on n'y lit "
                + "pas.", l, "OSError");
            }
            const s = cible.binaire ? octetsDe(f) : contenu();
            /* read(n) : au plus n caractères, ou n octets en mode 'rb'. */
            const n = args.length && args[0].t !== "none" ? num(args[0]) : -1;
            const fin = n < 0 ? s.length : Math.min(s.length, cible.pos + n);
            const reste = s.slice(cible.pos, fin);
            cible.pos = Math.max(cible.pos, fin);
            return cible.binaire ? Oct(reste) : Str(reste);
          }
          /* readlines() GARDE le « \n » de chaque ligne : c'est pour
             cela qu'on écrit souvent .strip() derrière. */
          case "readlines": {
            exige();
            const s = contenu().slice(cible.pos);
            cible.pos += s.length;
            return Lst(s.length ? s.split(/(?<=\n)/).map(Str) : []);
          }
          /* readline() rend une chaîne VIDE à la fin du fichier — et
             c'est ce qui arrête une boucle « while ligne: ». */
          case "readline": {
            exige();
            const s = contenu();
            if (cible.pos >= s.length) return Str("");
            const k = s.indexOf("\n", cible.pos);
            const bout = k < 0 ? s.length : k + 1;
            const ligne = s.slice(cible.pos, bout);
            cible.pos = bout;
            return Str(ligne);
          }
          case "write": {
            exige();
            if (cible.mode === "r") {
              throw new ErreurPy("Ce fichier est ouvert en lecture : on n'y écrit "
                + "pas. Ouvrez-le en mode 'w' ou 'a'.", l, "OSError");
            }
            if (cible.binaire) {
              if (!args.length || args[0].t !== "bytes") {
                throw new ErreurPy("En mode binaire, write() veut des octets : "
                  + "b'...' ou bytes([1, 2]).", l, "TypeError");
              }
              surDisque(l, () => poserOctets(f, octetsDe(f).concat(Array.from(args[0].v))));
              return Ent(args[0].v.length);
            }
            if (!args.length || args[0].t !== "str") {
              throw new ErreurPy("write() veut du texte. Pour écrire un nombre : "
                + "str(n).", l, "TypeError");
            }
            surDisque(l, () => { disque[f] = contenu() + args[0].v; });
            return Ent(args[0].v.length);
          }
          case "writelines": {
            exige();
            if (cible.mode === "r") {
              throw new ErreurPy("Ce fichier est ouvert en lecture.", l, "OSError");
            }
            for (const e of elements(args[0], l)) {
              if (e.t !== "str") {
                throw new ErreurPy("writelines() veut des textes.", l, "TypeError");
              }
              surDisque(l, () => { disque[f] = contenu() + e.v; });
            }
            return Nul;
          }
          case "close": cible.ouvert = false; return Nul;
          case "flush": return Nul;
          case "seek": cible.pos = args.length ? num(args[0]) : 0; return Nul;
          case "tell": return Ent(cible.pos);
        }
      }

      /* ── Le DICTIONNAIRE ── */
      if (cible.t === "dict") {
        const m = cible.m;
        switch (nom) {
          /* .keys(), .values() et .items() rendent ici de vraies listes.
             Python rend des « vues », qui suivent le dictionnaire s'il
             change ; la différence ne se voit que si l'on modifie
             pendant qu'on parcourt — ce qu'on ne doit pas faire. */
          case "keys": return Lst([...m.values()].map((e) => e.cle));
          case "values": return Lst([...m.values()].map((e) => e.val));
          case "items": return Lst([...m.values()].map((e) => Tup([e.cle, e.val])));
          /* .get() : la valeur, ou une valeur de secours au lieu d'une
             erreur. C'est LA méthode qui évite le « KeyError » — et le
             deuxième argument vaut None si on ne le donne pas. */
          case "get": {
            const e = m.get(empreinte(args[0], l));
            return e === undefined ? (args.length > 1 ? args[1] : Nul) : e.val;
          }
          /* .setdefault() lit, et crée si c'est absent. Il remplace le
             « if cle not in d: d[cle] = 0 » qu'on écrit sans cesse pour
             compter. */
          case "setdefault": {
            const c = empreinte(args[0], l);
            if (!m.has(c)) m.set(c, { cle: args[0], val: args.length > 1 ? args[1] : Nul });
            return m.get(c).val;
          }
          case "pop": {
            const c = empreinte(args[0], l);
            if (!m.has(c)) {
              if (args.length > 1) return args[1];
              throw new ErreurPy("pop() : la clé " + repr(args[0])
                + " n'est pas dans le dictionnaire.", l, "KeyError");
            }
            const v = m.get(c).val; m.delete(c); return v;
          }
          case "update": {
            if (!args.length || args[0].t !== "dict") {
              throw new ErreurPy("update() veut un autre dictionnaire.", l, "TypeError");
            }
            for (const [k, e] of args[0].m) m.set(k, { cle: e.cle, val: e.val });
            return Nul;
          }
          case "clear": m.clear(); return Nul;
          case "copy":
            return Dic(new Map([...m].map(([k, e]) => [k, { cle: e.cle, val: e.val }])));
        }
      }
      throw new ErreurPy("Un " + typeNom(cible) + " n'a pas de méthode « " + nom + " ».", l,
        "AttributeError");
    }

    /* Le mini-langage de format, après « : » dans une f-chaîne ou un
       format() : [remplissage][alignement][signe][0][largeur][,][.précision][type].
       « {prix:>8.2f} », « {nom:^12} », « {n:05d} », « {total:,} »,
       « {taux:.1%} ». Un nombre s'aligne à droite, un texte à gauche,
       comme en Python. */
    function formater(v, spec, l) {
      const m = /^(?:(.)?([<>^=]))?([+\- ])?(0)?(\d+)?([,_])?(?:\.(\d+))?([sdfFeEgGxXobc%n])?$/.exec(spec);
      if (!m) throw new ErreurPy("Format « " + spec + " » que je ne sais pas lire.", l, "ValueError");
      let [, rempl, align, signe, zero, larg, millier, prec, genre] = m;
      if (v.t === "objet") v = Str(ecrire(v));
      const estNb = estNombre(v);
      if (!genre) genre = estNb ? (v.t === "float" && prec !== undefined ? "g" : "") : "s";
      if (genre === "n") genre = v.t === "float" ? "g" : "d";
      if ("dxXobc".indexOf(genre) >= 0 && v.t === "float") {
        throw new ErreurPy("Le format « " + genre + " » veut un entier, pas un float : "
          + "« .0f » arrondit un flottant sans décimale.", l, "ValueError");
      }
      if (genre !== "s" && genre !== "" && !estNb) {
        throw new ErreurPy("Le format « " + spec + " » veut un nombre, pas un " + typeNom(v)
          + ".", l, "ValueError");
      }
      let corps;
      if (genre === "s") corps = ecrire(v);
      else if (genre === "") corps = ecrire(v.t === "bool" ? Ent(num(v)) : v);
      else {
        const x = num(v), p = prec === undefined ? 6 : +prec;
        const a = Math.abs(x);
        switch (genre) {
          case "d": corps = String(Math.trunc(a)); break;
          case "f": case "F": corps = a.toFixed(p); break;
          case "%": corps = (a * 100).toFixed(p) + "%"; break;
          case "e": case "E": {
            const t = a.toExponential(p).replace(/e([+-])(\d)$/, "e$10$2");
            corps = genre === "E" ? t.toUpperCase() : t;
            break;
          }
          case "g": case "G": {
            const q = p === 0 ? 1 : p;
            const ex = a === 0 ? 0 : Math.floor(Math.log10(a));
            corps = ex < -4 || ex >= q
              ? a.toExponential(q - 1).replace(/\.?0+e/, "e").replace(/e([+-])(\d)$/, "e$10$2")
              : String(Number(a.toPrecision(q)));
            if (genre === "G") corps = corps.toUpperCase();
            break;
          }
          case "x": corps = a.toString(16); break;
          case "X": corps = a.toString(16).toUpperCase(); break;
          case "o": corps = a.toString(8); break;
          case "b": corps = a.toString(2); break;
          case "c": corps = String.fromCodePoint(a); break;
        }
        if (millier && /^\d/.test(corps)) {
          const [ent, dec] = corps.split(".");
          corps = ent.replace(/\B(?=(\d{3})+(?!\d))/g, millier) + (dec !== undefined ? "." + dec : "");
        }
        const neg = x < 0 || Object.is(x, -0);
        corps = (neg ? "-" : signe === "+" ? "+" : signe === " " ? " " : "") + corps;
      }
      const n = larg ? +larg : 0;
      const lg = [...corps].length;
      if (lg >= n) return corps;
      if (zero && !align) { rempl = "0"; align = "="; }
      const c = rempl || " ";
      align = align || (estNb && genre !== "s" ? ">" : "<");
      const manque = n - lg;
      if (align === "<") return corps + c.repeat(manque);
      if (align === ">") return c.repeat(manque) + corps;
      if (align === "^") return c.repeat(Math.floor(manque / 2)) + corps + c.repeat(manque - Math.floor(manque / 2));
      const sg = /^[+\- ]/.test(corps) ? corps[0] : "";
      return sg + c.repeat(manque) + corps.slice(sg.length);
    }

    function egal(a, b) {
      /* Deux objets sont égaux s'ils sont le MÊME — à moins que leur
         classe n'écrive __eq__, qui dit alors ce qu'« égal » veut dire. */
      if (a.t === "objet" || b.t === "objet") {
        const o = a.t === "objet" ? a : b, autre = o === a ? b : a;
        const r = speciale(o, "__eq__", [autre]);
        if (r !== undefined && !(r.t === "native" && r.nom === "NotImplemented")) return vrai(r);
        return a === b;
      }
      if (a.t === "classe" || b.t === "classe" || a.t === "fonction" || b.t === "fonction") return a === b;
      if (estNombre(a) && estNombre(b)) return num(a) === num(b);
      if ((a.t === "complex" || estNombre(a)) && (b.t === "complex" || estNombre(b))) {
        const x = enCpx(a), y = enCpx(b);
        return x.re === y.re && x.im === y.im;
      }
      if (a.t === "native" && b.t === "native") return a.nom === b.nom;
      if (a.t !== b.t) return false;
      if (a.t === "bytes") return a.v.length === b.v.length && a.v.every((x, k) => x === b.v[k]);
      if (a.t === "list" || a.t === "tuple") {
        return a.v.length === b.v.length && a.v.every((x, k) => egal(x, b.v[k]));
      }
      /* Deux ensembles sont égaux s'ils ont les mêmes éléments, quel
         que soit l'ordre d'insertion : c'est la définition. */
      if (a.t === "set") {
        if (a.m.size !== b.m.size) return false;
        for (const k of a.m.keys()) if (!b.m.has(k)) return false;
        return true;
      }
      if (a.t === "dict") {
        if (a.m.size !== b.m.size) return false;
        for (const [k, e] of a.m) {
          if (!b.m.has(k) || !egal(e.val, b.m.get(k).val)) return false;
        }
        return true;
      }
      return a.v === b.v;
    }

    /* « a + b » sur des objets : a.__add__(b), et à défaut b.__radd__(a). */
    const DUNDER = { "+": "add", "-": "sub", "*": "mul", "/": "truediv", "//": "floordiv",
                     "%": "mod", "**": "pow", "&": "and", "|": "or", "^": "xor" };
    function binaire(op, a, b, l) {
      if (a.t === "ndarray" || b.t === "ndarray") return opTab(op, a, b, l, false);
      if ((a.t === "objet" || b.t === "objet") && DUNDER[op]) {
        if (a.t === "objet") {
          const r = speciale(a, "__" + DUNDER[op] + "__", [b]);
          if (r !== undefined) return r;
        }
        if (b.t === "objet") {
          const r = speciale(b, "__r" + DUNDER[op] + "__", [a]);
          if (r !== undefined) return r;
        }
        throw new ErreurPy("L'opérateur « " + op + " » ne s'applique pas à un " + typeNom(a)
          + " et un " + typeNom(b) + " : la classe n'écrit pas de méthode __" + DUNDER[op]
          + "__.", l, "TypeError");
      }
      /* JaziraCircuit : opérations binaires sur les entiers. Une carte en a
         besoin pour ses registres et ses masques. BigInt garde tous les bits. */
      if (["|", "&", "^", "<<", ">>", "~"].indexOf(op) >= 0
        && (a.t === "int" || a.t === "bool") && (b.t === "int" || b.t === "bool")) {
        const x = BigInt(num(a)), y = BigInt(num(b));
        if ((op === "<<" || op === ">>") && y < 0n) {
          throw new ErreurPy("negative shift count", l, "ValueError");
        }
        if (op === "<<" && y > 4096n) throw new ErreurPy("Décalage trop grand.", l, "OverflowError");
        const r = Number(op === "|" ? x | y : op === "&" ? x & y : op === "^" ? x ^ y
          : op === "<<" ? x << y : op === ">>" ? x >> y : ~x);
        return a.t === "bool" && b.t === "bool" && op.length === 1 && op !== "~" ? Bool(!!r) : Ent(r);
      }
      if (op === "<<" || op === ">>" || op === "~" || ("|&^".indexOf(op) >= 0 && estNombre(a) && estNombre(b))) {
        throw new ErreurPy("L'opérateur « " + op + " » veut des nombres entiers, pas un " + typeNom(a)
          + (op === "~" ? "." : " et un " + typeNom(b) + "."), l, "TypeError");
      }
      /* Les quatre opérations d'ensembles. Elles ne s'appliquent qu'à
         deux ensembles : « {1,2} | [3] » est refusé en Python aussi, et
         le message doit le dire plutôt que de convertir en silence. */
      if ("|&^".indexOf(op) >= 0 || (op === "-" && (a.t === "set" || b.t === "set"))) {
        if (a.t !== "set" || b.t !== "set") {
          throw new ErreurPy("L'opérateur « " + op + " » veut deux ensembles ; ici un "
            + typeNom(a) + " et un " + typeNom(b) + ".", l);
        }
        return operationEns(op, a, b);
      }
      if (op === "+" && a.t === "tuple" && b.t === "tuple") return Tup(a.v.concat(b.v));
      if (op === "*" && a.t === "tuple" && estNombre(b)) {
        let out = [];
        for (let k = 0; k < num(b); k++) out = out.concat(a.v);
        return Tup(out);
      }
      /* Le formatage à l'ancienne : « "%.2f" %% x ». Il est partout dans
         les corrigés, et sans lui une ligne juste était refusée. */
      if (op === "%" && a.t === "str") {
        const vals = b.t === "tuple" ? b.v : [b];
        let k = 0;
        const sortie = a.v.replace(/%(-?)(0?)(\d*)(?:\.(\d+))?([sdifgxXoc%])/g,
          function (tout, gauche, zero, large, prec, genre) {
            if (genre === "%") return "%";
            if (k >= vals.length) {
              throw new ErreurPy("Il manque une valeur pour « " + tout + " ».", l);
            }
            const x = vals[k++];
            let s;
            if (genre === "s") s = ecrire(x);
            else if (genre === "d" || genre === "i") s = String(Math.trunc(num(x)));
            else if (genre === "x") s = num(x).toString(16);   /* JaziraCircuit */
            else if (genre === "X") s = num(x).toString(16).toUpperCase();
            else if (genre === "o") s = num(x).toString(8);
            else if (genre === "c") s = x.t === "str" ? x.v : String.fromCharCode(num(x));
            else s = num(x).toFixed(prec === undefined ? 6 : +prec);
            if (large) {
              const n = +large;
              if (s.length < n) s = gauche ? s.padEnd(n) : s.padStart(n, zero ? "0" : " ");
            }
            return s;
          });
        if (k < vals.length) {
          throw new ErreurPy("« %% » reçoit " + vals.length + " valeur(s) pour " + k
            + " emplacement(s) dans la chaîne.", l);
        }
        return Str(sortie);
      }
      if (op === "+" && a.t === "str" && b.t === "str") return Str(a.v + b.v);
      if (op === "+" && a.t === "bytes" && b.t === "bytes") return Oct(a.v.concat(b.v), a.change);
      if (op === "*" && (a.t === "bytes" || b.t === "bytes") && (estNombre(a) || estNombre(b))) {
        const [o1, n1] = a.t === "bytes" ? [a, num(b)] : [b, num(a)], out = [];
        for (let k = 0; k < n1; k++) out.push(...o1.v);
        return Oct(out, o1.change);
      }
      if (op === "%" && a.t === "bytes") return deLatin(binaire("%", Str(texteLatin(a.v)),
        Tup((b.t === "tuple" ? b.v : [b]).map((x) => x.t === "bytes" ? Str(texteLatin(x.v)) : x)), l).v);
      if (op === "+" && a.t === "list" && b.t === "list") return Lst(a.v.concat(b.v));
      if (op === "*" && a.t === "str" && estNombre(b)) return Str(a.v.repeat(Math.max(0, num(b))));
      if (op === "*" && estNombre(a) && b.t === "str") return Str(b.v.repeat(Math.max(0, num(a))));
      if (op === "*" && a.t === "list" && estNombre(b)) {
        let out = [];
        for (let k = 0; k < num(b); k++) out = out.concat(a.v);
        return Lst(out);
      }
      if (op === "+" && (a.t === "str") !== (b.t === "str")) {
        throw new ErreurPy("On n'additionne pas un " + typeNom(a) + " et un "
          + typeNom(b) + ". Pour coller un nombre à du texte : str(n).", l, "TypeError",
          a.t === "str" ? 'can only concatenate str (not "' + typeNom(b) + '") to str'
            : "unsupported operand type(s) for +: '" + typeNom(a) + "' and '" + typeNom(b) + "'");
      }
      if ((a.t === "complex" && (estNombre(b) || b.t === "complex"))
          || (b.t === "complex" && estNombre(a))) return opComplexe(op, enCpx(a), enCpx(b), l);
      if (!estNombre(a) || !estNombre(b)) {
        throw new ErreurPy("L'opérateur « " + op + " » ne s'applique pas à un "
          + typeNom(a) + " et un " + typeNom(b) + ".", l, "TypeError");
      }
      const x = num(a), y = num(b);
      /* (−8) ** (1/3) : Python rend un complexe, pas une erreur */
      if (op === "**" && x < 0 && !Number.isInteger(y)) return opComplexe(op, Cpx(x, 0), Cpx(y, 0), l);
      const entier = (a.t !== "float") && (b.t !== "float");
      switch (op) {
        case "+": return nombre(x + y, entier);
        case "-": return nombre(x - y, entier);
        case "*": return nombre(x * y, entier);
        case "/":
          if (y === 0) throw new ErreurPy("Division par zéro.", l, "ZeroDivisionError", "division by zero");
          return Flo(x / y);                      /* « / » rend TOUJOURS un flottant */
        case "//":
          if (y === 0) throw new ErreurPy("Division entière par zéro.", l,
            "ZeroDivisionError", "division by zero");
          return nombre(Math.floor(x / y), entier);
        case "%":
          if (y === 0) throw new ErreurPy("Modulo par zéro.", l, "ZeroDivisionError", "division by zero");
          /* Le modulo de Python suit le signe du DIVISEUR : −7 % 3 vaut 2,
             et non −1 comme en C ou en JavaScript. */
          return nombre(x - Math.floor(x / y) * y, entier);
        case "**": {
          const v = Math.pow(x, y);
          return nombre(v, entier && y >= 0);
        }
      }
      throw new ErreurPy("Opérateur inconnu : " + op, l);
    }

    function enCpx(x) { return x.t === "complex" ? x : Cpx(num(x), 0); }
    function opComplexe(op, a, b, l) {
      switch (op) {
        case "+": return Cpx(a.re + b.re, a.im + b.im);
        case "-": return Cpx(a.re - b.re, a.im - b.im);
        case "*": return Cpx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
        case "/": {
          /* l'algorithme de Smith, celui de Python : mêmes derniers chiffres */
          if (b.re === 0 && b.im === 0) throw new ErreurPy("Division d'un complexe par zéro.", l, "ZeroDivisionError");
          if (Math.abs(b.re) >= Math.abs(b.im)) {
            const r = b.im / b.re, d = b.re + b.im * r;
            return Cpx((a.re + a.im * r) / d, (a.im - a.re * r) / d);
          }
          const r = b.re / b.im, d = b.re * r + b.im;
          return Cpx((a.re * r + a.im) / d, (a.im * r - a.re) / d);
        }
        case "**": {
          if (b.im === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 64) {
            /* puissance entière : des produits, donc (1+1j)**2 vaut 2j tout rond */
            let r = Cpx(1, 0), base = b.re < 0 ? opComplexe("/", Cpx(1, 0), a, l) : a;
            for (let k = 0; k < Math.abs(b.re); k++) r = opComplexe("*", r, base, l);
            return r;
          }
          if (a.re === 0 && a.im === 0) {
            if (b.re > 0) return Cpx(0, 0);
            throw new ErreurPy("0 ne s'élève pas à cette puissance.", l, "ZeroDivisionError");
          }
          const va = Math.hypot(a.re, a.im), at = Math.atan2(a.im, a.re);
          let lg = Math.pow(va, b.re), ph = at * b.re;
          if (b.im !== 0) { lg /= Math.exp(at * b.im); ph += b.im * Math.log(va); }
          return Cpx(lg * Math.cos(ph), lg * Math.sin(ph));
        }
      }
      throw new ErreurPy("L'opérateur « " + op + " » ne s'applique pas aux nombres complexes : "
        + "+, -, *, / et ** seulement.", l, "TypeError");
    }

    const REFLET = { "<": ["lt", "gt"], ">": ["gt", "lt"], "<=": ["le", "ge"], ">=": ["ge", "le"] };
    function comparer(op, a, b, l) {
      if (a.t === "ndarray" || b.t === "ndarray") return opTab(op, a, b, l, true);
      if (op === "==") return Bool(egal(a, b));
      if (op === "!=") {
        if (a.t === "objet") { const r = speciale(a, "__ne__", [b]); if (r !== undefined) return Bool(vrai(r)); }
        return Bool(!egal(a, b));
      }
      /* « a < b » sur des objets : a.__lt__(b), sinon b.__gt__(a). C'est
         ce qui permet de trier une liste d'objets sans clé. */
      if (a.t === "objet" || b.t === "objet") {
        const [direct, reflet] = REFLET[op];
        if (a.t === "objet") { const r = speciale(a, "__" + direct + "__", [b]); if (r !== undefined) return Bool(vrai(r)); }
        if (b.t === "objet") { const r = speciale(b, "__" + reflet + "__", [a]); if (r !== undefined) return Bool(vrai(r)); }
        throw new ErreurPy("On ne compare pas deux « " + typeNom(a) + " » avec « " + op + " » : "
          + "la classe n'écrit pas __" + direct + "__. Pour trier, on donne une clé : "
          + "sorted(liste, key=lambda o: o.attribut).", l, "TypeError");
      }
      if (a.t === "bytes" && b.t === "bytes") { a = Str(texteLatin(a.v)); b = Str(texteLatin(b.v)); }
      if (a.t === "str" && b.t === "str") {
        const r = a.v < b.v ? -1 : a.v > b.v ? 1 : 0;
        return Bool(op === "<" ? r < 0 : op === ">" ? r > 0 : op === "<=" ? r <= 0 : r >= 0);
      }
      /* Deux listes ou deux tuples se comparent élément par élément,
         comme deux mots se comparent lettre par lettre : on s'arrête au
         premier qui diffère. C'est ce qui permet de trier une liste de
         tuples, et donc de trier « par nom, puis par prénom » sans rien
         écrire de plus. */
      if ((a.t === "list" || a.t === "tuple") && a.t === b.t) {
        const n = Math.min(a.v.length, b.v.length);
        for (let k = 0; k < n; k++) {
          if (!egal(a.v[k], b.v[k])) {
            return comparer(op, a.v[k], b.v[k], l);
          }
        }
        const x = a.v.length, y = b.v.length;
        return Bool(op === "<" ? x < y : op === ">" ? x > y : op === "<=" ? x <= y : x >= y);
      }
      if (!estNombre(a) || !estNombre(b)) {
        throw new ErreurPy("On ne compare pas un " + typeNom(a) + " et un "
          + typeNom(b) + " avec « " + op + " ».", l, "TypeError");
      }
      const x = num(a), y = num(b);
      return Bool(op === "<" ? x < y : op === ">" ? x > y : op === "<=" ? x <= y : x >= y);
    }

    /* Ce qu'on peut parcourir, et ce que ça donne. Un dictionnaire rend
       ses CLÉS — comme en Python, et c'est la source d'étonnement n° 1 :
       « for x in d » ne donne pas les valeurs. */
    /* ── Les générateurs (20 déc. 2026) ──────────────────────────────
       Le corps d'une fonction qui contient « yield » est rejoué par un
       générateur JavaScript : chaque instruction qui contient un yield
       est déroulée ici, pas à pas ; toutes les autres passent par
       executerInstruction, comme d'habitude. Le générateur s'arrête donc
       VRAIMENT entre deux valeurs : ses print() se mêlent à ceux de la
       boucle qui le lit, exactement comme en Python, et un générateur
       sans fin (« while True: yield … ») se lit tant qu'on le demande. */
    const avecYield = new WeakMap();
    function contientYield(n) {
      if (!n || typeof n !== "object") return false;
      if (Array.isArray(n)) return n.some(contientYield);
      if (avecYield.has(n)) return avecYield.get(n);
      let r = false;
      if (n.k === "yield") r = true;
      else if (n.k === "def" || n.k === "classe" || n.k === "lambda") r = false;
      else {
        for (const c in n) {
          const v = n[c];
          if (v && typeof v === "object" && contientYield(v)) { r = true; break; }
        }
      }
      avecYield.set(n, r);
      return r;
    }
    const paresseux = (nom, it) => ({ t: "generateur", nom, iterateur: true, it, fini: false, id: ++compteurId });
    function avancer(g, envoi, l) {
      if (g.fini) return null;
      if (g.coroutine) throw new ErreurPy("« " + g.nom + "() » est une fonction async : lance-la avec await, "
        + "create_task() ou asyncio.run().", l, "TypeError", "'coroutine' object is not an iterator");
      if (g.enCours) throw new ErreurPy("Ce générateur est déjà en train de tourner.", l, "ValueError",
        "generator already executing");
      g.enCours = true;
      g.demarre = true;
      if (g.local) pile.push(g.local);
      try {
        const r = g.it.next(envoi);
        if (r.done) { g.fini = true; g.retour = r.value || Nul; return null; }
        return r.value;
      } catch (e) {
        g.fini = true;
        if (e instanceof Retour) { g.retour = e.v; return null; }
        throw e;
      } finally {
        g.enCours = false;
        if (g.local) pile.pop();
      }
    }
    function* parcourirGen(g, l) {
      for (;;) {
        compter(l);
        const v = avancer(g, undefined, l);
        if (v === null) return;
        yield v;
      }
    }
    function* parcourir(src, l) {
      if (src.t === "generateur") yield* parcourirGen(src, l);
      else yield* elements(src, l);
    }
    function* genBloc(corps, env) {
      for (const st of corps) yield* genInstr(st, env);
    }
    function* genEval(e, env) {
      if (e.k === "yield") {
        if (e.depuis) {
          const src = evaluer(e.e, env);
          if (src.t === "generateur") {
            let envoi;
            for (;;) {
              const v = avancer(src, envoi, e.l);
              if (v === null) return src.retour || Nul;
              envoi = yield v;
            }
          }
          for (const x of elements(src, e.l)) yield x;
          return Nul;
        }
        const recu = yield (e.e ? evaluer(e.e, env) : Nul);
        return recu === undefined ? Nul : recu;
      }
      if (contientYield(e)) {
        throw new ErreurPy("« yield » s'écrit au début de la ligne, ou juste après « = » : "
          + "ici, il est au milieu d'un calcul. On range d'abord la valeur reçue dans "
          + "une variable.", e.l);
      }
      return evaluer(e, env);
    }
    function* genBoucle(corps, env) {
      try { yield* genBloc(corps, env); return 0; }
      catch (e) {
        if (e instanceof Casser) return 1;
        if (e instanceof Suivant) return 0;
        throw e;
      }
    }
    function* genInstr(n, env) {
      if (!contientYield(n)) { executerInstruction(n, env); return; }
      compter(n.l);
      switch (n.k) {
        case "expression": yield* genEval(n.e, env); return;
        case "affecter": {
          const v = yield* genEval(n.val, env);
          executerInstruction(Object.assign({}, n, { val: { k: "deja", v, l: n.l } }), env);
          return;
        }
        case "retour": throw new Retour(n.e ? yield* genEval(n.e, env) : Nul);
        case "si": {
          if (vrai(evaluer(n.cond, env))) { yield* genBloc(n.corps, env); return; }
          for (const b of n.sinonsi) {
            if (vrai(evaluer(b.cond, env))) { yield* genBloc(b.corps, env); return; }
          }
          if (n.sinon) yield* genBloc(n.sinon, env);
          return;
        }
        case "tantque": {
          while (vrai(evaluer(n.cond, env))) {
            compter(n.l);
            if ((yield* genBoucle(n.corps, env)) === 1) break;
          }
          return;
        }
        case "pour": {
          const src = evaluer(n.source, env);
          for (const x of parcourir(src, n.l)) {
            compter(n.l);
            affecterCible(n.cible, x, env, n.l);
            if ((yield* genBoucle(n.corps, env)) === 1) break;
          }
          return;
        }
        case "avec": {
          const v = evaluer(n.e, env);
          let entree = v;
          if (v.t === "objet") {
            const r = speciale(v, "__enter__", []);
            if (r !== undefined) entree = r;
          }
          if (n.alias) affecterCible(n.alias, entree, env, n.l);
          try { yield* genBloc(n.corps, env); }
          finally {
            if (v.t === "fichier") v.ouvert = false;
            if (v.t === "objet") speciale(v, "__exit__", [Nul, Nul, Nul]);
          }
          return;
        }
        case "essayer": {
          let leve = null;
          try { yield* genBloc(n.essai, env); }
          catch (e) {
            if (e === ATTENTE) throw e;
            if (e instanceof Retour || e instanceof Casser || e instanceof Suivant || !e || !e.estPy) {
              if (n.enfin) yield* genBloc(n.enfin, env);
              throw e;
            }
            leve = e;
          }
          if (leve) {
            for (const p of n.prises) {
              if (!attrape(leve, p.classe)) continue;
              if (p.alias) {
                poser(env, p.alias, leve.objet || { t: "exception", classe: leve.classe,
                  v: leve.python !== undefined ? leve.python : leve.message });
              }
              enTraitement.push(leve);
              try { yield* genBloc(p.corps, env); }
              finally {
                enTraitement.pop();
                if (n.enfin) yield* genBloc(n.enfin, env);
              }
              return;
            }
            if (n.enfin) yield* genBloc(n.enfin, env);
            throw leve;
          }
          if (n.sinon) yield* genBloc(n.sinon, env);
          if (n.enfin) yield* genBloc(n.enfin, env);
          return;
        }
      }
      throw new ErreurPy("« yield » n'est pas pris en charge à cet endroit.", n.l);
    }
    function* genComprehension(n, env) {
      const local = { vars: Object.create(null), parent: env };
      function* tour(k) {
        if (k === n.clauses.length) { yield evaluer(n.valeur, local); return; }
        const c = n.clauses[k];
        for (const x of parcourir(evaluer(c.source, local), n.l)) {
          compter(n.l);
          affecterCible(c.cible, x, local, n.l);
          if (c.filtres.every((f) => vrai(evaluer(f, local)))) yield* tour(k + 1);
        }
      }
      yield* tour(0);
    }

    /* Les quatre opérations d'ensembles, faites comme CPython les fait,
       pour que l'ordre du résultat soit le même. */
    function operationEns(op, a, b) {
      const ca = cpDe(a), cb = cpDe(b);
      if (!ca || !cb) {
        const m = new Map();
        if (op === "|") { for (const [k, v] of a.m) m.set(k, v); for (const [k, v] of b.m) m.set(k, v); }
        if (op === "&") { for (const [k, v] of a.m) if (b.m.has(k)) m.set(k, v); }
        if (op === "-") { for (const [k, v] of a.m) if (!b.m.has(k)) m.set(k, v); }
        if (op === "^") {
          for (const [k, v] of a.m) if (!b.m.has(k)) m.set(k, v);
          for (const [k, v] of b.m) if (!a.m.has(k)) m.set(k, v);
        }
        return Ens(m, null);
      }
      const val = (k) => (a.m.has(k) ? a.m.get(k) : b.m.get(k));
      if (op === "|") {
        const r = ensCopie(a);
        for (const [k, v] of b.m) r.m.set(k, v);
        cpFusionner(r.cp, cb);
        return r;
      }
      if (op === "&") {
        /* On parcourt le plus petit, on garde ce qui est dans l'autre. */
        let grand = a, petit = b;
        if (b.m.size > a.m.size) { grand = b; petit = a; }
        const r = Ens(new Map(), cpNeuve());
        for (const e of cpEntrees(cpDe(petit))) {
          if (grand.m.has(e.k)) { r.m.set(e.k, val(e.k)); cpAjouter(r.cp, e.h, e.k); }
        }
        return r;
      }
      if (op === "-") {
        if ((a.m.size >> 2) > b.m.size) {
          const r = ensCopie(a);
          for (const e of cpEntrees(cb)) if (r.m.has(e.k)) { r.m.delete(e.k); cpRetirer(r.cp, e.h, e.k); }
          return r;
        }
        const r = Ens(new Map(), cpNeuve());
        for (const e of cpEntrees(ca)) {
          if (!b.m.has(e.k)) { r.m.set(e.k, a.m.get(e.k)); cpAjouter(r.cp, e.h, e.k); }
        }
        return r;
      }
      /* « ^ » : une copie de b, puis chaque élément de a y entre ou en sort
         (l'élément qui entre reprend une case effacée : cpAjouter). */
      const r = ensCopie(b);
      for (const e of cpEntrees(ca)) {
        if (r.m.has(e.k)) { r.m.delete(e.k); cpRetirer(r.cp, e.h, e.k); }
        else { r.m.set(e.k, a.m.get(e.k)); cpAjouter(r.cp, e.h, e.k); }
      }
      return r;
    }

    /* JaziraCircuit : un octet, et une suite d'octets. */
    function octet(x, l) {
      if (!x || (x.t !== "int" && x.t !== "bool")) throw new ErreurPy("Un octet est un entier, pas un "
        + typeNom(x || Nul) + ".", l, "TypeError");
      const v = num(x);
      if (v < 0 || v > 255) throw new ErreurPy("Un octet va de 0 à 255, pas " + v + ".", l, "ValueError");
      return v;
    }
    function faireOctets(args, change, l) {
      const x = args[0];
      if (!x) return Oct([], change);
      if (x.t === "bytes") return Oct(x.v, change);
      const propre = speciale(x, "__bytes__", []); /* JaziraCircuit : bytes(UUID). */
      if (propre && propre.t === "bytes") return Oct(propre.v, change);
      if (x.t === "str") {
        if (args.length < 2) throw new ErreurPy("Précise l'encodage : bytes(texte, \"utf-8\").", l, "TypeError",
          "string argument without an encoding");
        return Oct(utf8Octets(x.v), change);
      }
      if (x.t === "int" || x.t === "bool") {
        if (num(x) < 0 || num(x) > 4194304) throw new ErreurPy("Longueur d'octets impossible : " + num(x) + ".", l, "ValueError");
        return Oct(new Array(num(x)).fill(0), change);
      }
      return Oct(elements(x, l).map((e) => octet(e, l)), change);
    }
    /* Les méthodes des octets : celles d'un texte, appliquées signe à signe. */
    function methodeOctets(cible, nom, args, l, nommes) {
      if (nom === "decode") return Str(octetsUtf8(cible.v, l));
      if (nom === "hex") {
        const sep = args[0] ? (args[0].t === "bytes" ? texteLatin(args[0].v) : args[0].v) : "";
        return Str(cible.v.map((x) => x.toString(16).padStart(2, "0")).join(sep));
      }
      if (cible.change && nom === "append") { cible.v.push(octet(args[0], l)); return Nul; }
      if (cible.change && nom === "extend") {
        cible.v.push(...elements(args[0], l).map((e) => octet(e, l))); return Nul;
      }
      if (nom === "join") {
        const out = [];
        elements(args[0], l).forEach((e, k) => { if (k) out.push(...cible.v); out.push(...elements(e, l).map((y) => octet(y, l))); });
        return Oct(out, cible.change);
      }
      if (["find", "rfind", "index", "rindex", "count", "startswith", "endswith", "split", "rsplit", "strip", "lstrip", "rstrip",
           "replace", "upper", "lower", "isdigit", "isalpha", "isspace", "partition", "rpartition", "splitlines"].indexOf(nom) < 0) {
        throw new ErreurPy("Un " + typeNom(cible) + " n'a pas de méthode « " + nom + " ».", l, "AttributeError",
          "'" + typeNom(cible) + "' object has no attribute '" + nom + "'");
      }
      const enTexte = (x) => {
        if (x.t === "bytes") return Str(texteLatin(x.v));
        if (x.t === "str") throw new ErreurPy(nom + "() attend des octets : écris b\"…\" au lieu de \"…\".", l, "TypeError",
          "a bytes-like object is required, not 'str'");
        if (x.t === "tuple") return Tup(x.v.map(enTexte));
        return x;
      };
      const enOctets = (x) => x.t === "str" ? deLatin(x.v, cible.change)
        : x.t === "list" ? Lst(x.v.map(enOctets)) : x.t === "tuple" ? Tup(x.v.map(enOctets)) : x;
      return enOctets(methode(Str(texteLatin(cible.v)), nom, args.map(enTexte), l, nommes));
    }
    function elements(x, l) {
      if (x.t === "bytes") return x.v.map(Ent);
      if (x.t === "list" || x.t === "tuple") return x.v;
      if (x.t === "ndarray") {
        if (x.forme.length === 1) return x.v.map((y, k) => caseDe(x, k));
        const c = x.forme[1];
        return Array.from({ length: x.forme[0] }, (_, i) => Tab(x.v.slice(i * c, i * c + c), [c], x.bool));
      }
      if (x.t === "str") return x.v.split("").map(Str);
      if (x.t === "set") return ordreEns(x);
      if (x.t === "generateur") return [...parcourirGen(x, l)];
      if (x.t === "dict") return [...x.m.values()].map((e) => e.cle);
      /* « for ligne in fichier » : c'est l'écriture la plus
         courante, et elle rend les lignes une par une, « \n » compris
         — comme readlines(). */
      if (x.t === "fichier") {
        const s = (disque[x.nom] === undefined ? "" : disque[x.nom]).slice(x.pos);
        x.pos += s.length;
        return s.length ? s.split(/(?<=\n)/).map(Str) : [];
      }
      /* Un objet se parcourt si sa classe le dit : __iter__ rend une
         suite (ici, on accepte qu'elle rende directement une liste). */
      if (x.t === "objet") {
        const it = speciale(x, "__iter__", []);
        if (it !== undefined && it !== x) return elements(it, l);
        throw new ErreurPy("On ne parcourt pas un objet « " + x.classe.nom + " » : sa classe "
          + "n'écrit pas __iter__. Parcourez plutôt la liste qu'il contient.", l, "TypeError");
      }
      throw new ErreurPy("On ne parcourt pas un " + typeNom(x)
        + " : « for » veut une liste, un tuple, une chaîne, un ensemble, "
        + "un dictionnaire ou un range().", l);
    }

    function indexer(cible, idx, l) {
      if (cible.t === "ndarray") return indexerTab(cible, idx, l);
      if (idx.t === "tuple" && idx.v.some((x) => x.t === "tranche")) {
        throw new ErreurPy("« : » et la virgule entre crochets ne servent qu'aux tableaux numpy.", l, "TypeError");
      }
      if (cible.t === "objet") {
        const r = speciale(cible, "__getitem__", [idx]);
        if (r !== undefined) return r;
        throw new ErreurPy("Un objet « " + cible.classe.nom + " » ne s'indexe pas : sa "
          + "classe n'écrit pas __getitem__.", l, "TypeError");
      }
      /* Le dictionnaire s'indexe par sa CLÉ, pas par un rang. Et une
         clé absente lève une erreur — c'est là que .get() prend son
         sens, puisqu'il rend None au lieu de s'arrêter. */
      if (cible.t === "dict") {
        const e = cible.m.get(empreinte(idx, l));
        if (e === undefined) {
          throw new ErreurPy("La clé " + repr(idx) + " n'est pas dans le dictionnaire. "
            + "Pour une valeur par défaut au lieu d'une erreur : .get(" + repr(idx)
            + ").", l, "KeyError", repr(idx));
        }
        return e.val;
      }
      if (cible.t === "set") {
        throw new ErreurPy("Un ensemble ne s'indexe pas : ses éléments n'ont pas "
          + "d'ordre. On le parcourt avec « for », ou on teste avec « in ».", l,
          "TypeError");
      }
      if (!estNombre(idx)) {
        throw new ErreurPy("Un indice est un entier, pas un " + typeNom(idx) + ".", l,
          "TypeError");
      }
      let k = num(idx);
      const n = cible.t === "str" || cible.t === "list" || cible.t === "tuple" || cible.t === "bytes"
              ? cible.v.length : -1;
      if (n < 0) throw new ErreurPy("Un " + typeNom(cible) + " ne s'indexe pas.", l,
        "TypeError");
      if (k < 0) k += n;
      if (k < 0 || k >= n) {
        throw new ErreurPy("Indice " + num(idx) + " hors de la "
          + (cible.t === "str" ? "chaîne" : cible.t === "tuple" ? "séquence" : "liste")
          + " : elle a " + n
          + " élément" + (n > 1 ? "s" : "") + ", donc les indices vont de 0 à "
          + (n - 1) + ".", l, "IndexError",
          (cible.t === "str" ? "string" : cible.t) + " index out of range");
      }
      return cible.t === "str" ? Str(cible.v[k]) : cible.t === "bytes" ? Ent(cible.v[k]) : cible.v[k];
    }

    /* Poser une valeur dans un ou plusieurs noms. Un seul nom : on pose.
       Plusieurs : la valeur doit être une suite de la bonne longueur, et
       le message le dit quand elle ne l'est pas — c'est l'erreur qu'on
       fait en oubliant .items(). */
    function affecterCible(c, val, env, l) {
      if (c.k === "nom") { poser(env, c.v, val); return; }
      if (c.k === "attribut") { poserAttribut(evaluer(c.e, env), c.nom, val, l); return; }
      if (c.k === "index") { poserCase(evaluer(c.e, env), evaluer(c.i, env), val, l); return; }
      /* JaziraCircuit : « tampon[0:2] = b"ab" », pour un bytearray ou une liste. */
      if (c.k === "tranche") {
        const x = evaluer(c.e, env), n = x.v && x.v.length;
        if (x.t !== "list" && !(x.t === "bytes" && x.change)) {
          throw new ErreurPy("On ne remplace pas une tranche d'un " + typeNom(x) + ".", l, "TypeError");
        }
        if (c.pas) throw new ErreurPy("Une tranche avec un pas ne se remplace pas ici.", l, "ValueError");
        const borne = (e, d) => { if (!e) return d; let k = num(evaluer(e, env)); if (k < 0) k += n; return Math.max(0, Math.min(n, k)); };
        const a = borne(c.a, 0), b = Math.max(a, borne(c.b, n)), el = elements(val, l);
        x.v.splice(a, b - a, ...(x.t === "bytes" ? el.map((e) => octet(e, l)) : el));
        return;
      }
      const cibles = c.el;
      if (["tuple", "list", "str", "set", "dict", "bytes"].indexOf(val.t) < 0) {
        throw new ErreurPy("Il y a " + cibles.length + " noms à gauche, et à droite un "
          + typeNom(val) + " qui ne se découpe pas. Pour parcourir un dictionnaire par "
          + "couples : « for cle, valeur in d.items() ».", l, "TypeError");
      }
      const el = elements(val, l);
      const iEt = cibles.findIndex((x) => x.k === "etoile");
      if (iEt >= 0) {
        const apres = cibles.length - iEt - 1;
        if (el.length < iEt + apres) {
          throw new ErreurPy("Il y a " + (cibles.length - 1) + " noms sans étoile à gauche, et "
            + "seulement " + el.length + " valeur" + (el.length > 1 ? "s" : "") + " à droite.",
            l, "ValueError");
        }
        cibles.forEach((sous, k) => {
          if (k < iEt) affecterCible(sous, el[k], env, l);
          else if (k === iEt) affecterCible(sous.e, Lst(el.slice(iEt, el.length - apres)), env, l);
          else affecterCible(sous, el[el.length - (cibles.length - k)], env, l);
        });
        return;
      }
      if (el.length !== cibles.length) {
        throw new ErreurPy("Il y a " + cibles.length + " noms à gauche et "
          + el.length + " valeur" + (el.length > 1 ? "s" : "") + " à droite.",
          l, "ValueError");
      }
      cibles.forEach((sous, k) => affecterCible(sous, el[k], env, l));
    }
    function poserCase(cible, idx, val, l) {
      if (cible.t === "ndarray") { poserTab(cible, idx, val, l); return; }
      /* La case d'un dictionnaire : « d[cle] = valeur » CRÉE la
         clé si elle n'existe pas. C'est ce qui le distingue d'une
         liste, où l'indice doit déjà être là. */
      if (cible.t === "dict") {
        cible.m.set(empreinte(idx, l), { cle: idx, val });
        return;
      }
      if (cible.t === "objet") {
        if (speciale(cible, "__setitem__", [idx, val]) !== undefined) return;
      }
      if (cible.t === "tuple") {
        throw new ErreurPy("Un tuple ne se modifie pas : « t[" + ecrire(idx)
          + "] = … » est impossible. C'est sa raison d'être : pour changer, "
          + "prenez une liste.", l, "TypeError", "'tuple' object does not support item assignment");
      }
      if (cible.t !== "list" && !(cible.t === "bytes" && cible.change)) {
        throw new ErreurPy("On ne modifie pas une case d'un " + typeNom(cible)
          + ", une chaîne ne se change pas sur place.", l, "TypeError");
      }
      let k = num(idx);
      if (k < 0) k += cible.v.length;
      if (k < 0 || k >= cible.v.length) {
        throw new ErreurPy("Indice " + num(idx) + " hors de la liste (0 à "
          + (cible.v.length - 1) + ").", l, "IndexError",
          "list assignment index out of range");
      }
      cible.v[k] = cible.t === "bytes" ? octet(val, l) : val;
    }
    function lireCible(c, env, l) {
      if (c.k === "nom") return evaluer(c, env);
      if (c.k === "attribut") return attribut(evaluer(c.e, env), c.nom, l);
      return indexer(evaluer(c.e, env), evaluer(c.i, env), l);
    }

    /* Une exception Python, telle qu'un « except » la voit. Les classes
       sont rangées en familles : « except Exception » attrape tout, et
       « except LookupError » attrape IndexError comme KeyError. */
    const FAMILLES = {
      ValueError: ["ValueError", "Exception", "BaseException"],
      TypeError: ["TypeError", "Exception", "BaseException"],
      KeyError: ["KeyError", "LookupError", "Exception", "BaseException"],
      IndexError: ["IndexError", "LookupError", "Exception", "BaseException"],
      ZeroDivisionError: ["ZeroDivisionError", "ArithmeticError", "Exception", "BaseException"],
      NameError: ["NameError", "Exception", "BaseException"],
      AttributeError: ["AttributeError", "Exception", "BaseException"],
      FileNotFoundError: ["FileNotFoundError", "OSError", "IOError", "Exception", "BaseException"],
      PermissionError: ["PermissionError", "OSError", "IOError", "Exception", "BaseException"],
      OSError: ["OSError", "IOError", "Exception", "BaseException"],
      ImportError: ["ImportError", "Exception", "BaseException"],
      StopIteration: ["StopIteration", "Exception", "BaseException"],
      NotImplementedError: ["NotImplementedError", "RuntimeError", "Exception", "BaseException"],
      RuntimeError: ["RuntimeError", "Exception", "BaseException"],
      AssertionError: ["AssertionError", "Exception", "BaseException"],
      LookupError: ["LookupError", "Exception", "BaseException"],
      ArithmeticError: ["ArithmeticError", "Exception", "BaseException"],
      EOFError: ["EOFError", "Exception", "BaseException"],
      Exception: ["Exception", "BaseException"],
      BaseException: ["BaseException"], /* JaziraCircuit : asyncio.CancelledError en dérive. */
      UnicodeError: ["UnicodeError", "ValueError", "Exception", "BaseException"],
      OverflowError: ["OverflowError", "ArithmeticError", "Exception", "BaseException"],
      MemoryError: ["MemoryError", "Exception", "BaseException"],
      KeyboardInterrupt: ["KeyboardInterrupt", "BaseException"],
    };
    /* La famille d'une exception qu'on a dérivée soi-même : ses classes,
       puis celle de l'exception de base dont elle descend. */
    function familleDe(classe) {
      return classe.mro.map((c) => c.nom).concat(FAMILLES[classe.exception] || ["Exception", "BaseException"]);
    }
    function attrape(leve, classesEcrites) {
      if (!classesEcrites) return true;        /* « except: » tout nu */
      const fam = leve.famille || FAMILLES[leve.classe] || ["Exception", "BaseException"];
      return classesEcrites.some((c) => fam.indexOf(c) >= 0);
    }

    /* JaziraCircuit : la fonction et les arguments d'un appel, sans
       l'appeler. Rend { valeur } quand l'appel est déjà fait. */
    function preparerAppel(n, env) {
      const args = [];
      const nommes = Object.create(null);
      for (const a of n.args) {
        if (a.k === "etoile") args.push(...elements(evaluer(a.e, env), n.l));
        else if (a.k === "etoile2") {
          const d = evaluer(a.e, env);
          if (d.t !== "dict") throw new ErreurPy("« ** » veut un dictionnaire.", n.l, "TypeError");
          for (const e of d.m.values()) nommes[ecrire(e.cle)] = e.val;
        } else args.push(evaluer(a, env));
      }
      for (const cle in (n.nommes || {})) nommes[cle] = evaluer(n.nommes[cle], env);
      /* super() : sans argument, comme en Python 3 — il retrouve la
         classe de la méthode en cours et l'objet qu'elle a reçu. */
      if (n.f.k === "nom" && n.f.v === "super" && chercher(env, "super") === undefined) {
        const classe = chercher(env, " classe"), soi = chercher(env, " soi");
        if (!classe || !soi) {
          throw new ErreurPy("super() ne s'emploie que dans une méthode de classe.", n.l,
            "RuntimeError");
        }
        return { valeur: { t: "super", classe, soi } };
      }
      if (n.f.k === "attribut") {
        const cible = evaluer(n.f.e, env);
        if (estObjetPy(cible)) return { f: attribut(cible, n.f.nom, n.l), args, nommes, nomVu: n.f.brut };
        return { valeur: methode(cible, n.f.nom, args, n.l, nommes) };
      }
      return { f: evaluer(n.f, env), args, nommes, nomVu: n.f.v };
    }

    function evaluer(n, env) {
      compter(n.l);
      switch (n.k) {
        case "nombre": return n.imag ? Cpx(0, n.v) : nombre(n.v, n.entier);
        case "constante": return n.v;
        case "chaine": return n.octets ? deLatin(n.v) : Str(n.v);
        case "bool": return Bool(n.v);
        case "rien": return Nul;
        case "liste": return Lst(n.el.map((e) => evaluer(e, env)));
        case "tuple": return Tup(n.el.map((e) => evaluer(e, env)));
        case "ensemble": {
          const m = new Map();
          for (const e of n.el) {
            const v = evaluer(e, env);
            /* Le doublon disparaît sans un mot : « {21, 53, 21} » ne
               garde que deux éléments. La Map s'en charge toute seule. */
            m.set(empreinte(v, n.l), v);
          }
          /* Trois constantes ou plus : Python les range d'abord dans un
             frozenset, puis le verse dans un ensemble vide. L'ordre n'est
             donc pas celui d'ajouts un à un. */
          const constante = (e) => e.k === "nombre" || e.k === "bool"
            || (e.k === "moins" && e.e && e.e.k === "nombre");
          if (n.el.length > 2 && n.el.every(constante)) {
            const fz = cpSequence(n.el.map((e) => evaluer(e, env)), (v) => empreinte(v, n.l));
            if (!fz) return Ens(m, null);
            const cp = cpNeuve(); cpFusionner(cp, fz);
            return Ens(m, cp);
          }
          return Ens(m);
        }
        case "dico": {
          const m = new Map();
          for (const p of n.paires) {
            const cle = evaluer(p.cle, env);
            m.set(empreinte(cle, n.l), { cle, val: evaluer(p.val, env) });
          }
          return Dic(m);
        }
        case "nom": {
          const v = chercher(env, n.v);
          if (v === undefined) {
            if (NATIVES[n.v] && n.v !== "super") return { t: "native", nom: n.v };
            throw new ErreurPy("La variable « " + n.v + " » n'existe pas encore. "
              + "Elle doit être affectée avant d'être lue.", n.l, "NameError",
              "name '" + n.v + "' is not defined");
          }
          return v;
        }
        case "deja": return n.v;
        case "attendre": throw new ErreurPy("« await » ne sert que dans une fonction « async def » lancée "
          + "par asyncio.run().", n.l, "SyntaxError");
        case "yield":
          throw new ErreurPy("« yield » ne s'écrit que dans une fonction, au début d'une ligne "
            + "ou juste après « = ».", n.l, "SyntaxError");
        case "comparaisons": {
          let gauche = evaluer(n.premier, env), res = Bool(true);
          for (const m of n.maillons) {
            const droite = evaluer(m.d, env);
            res = evaluer(m.fab({ k: "deja", v: gauche, l: n.l }, { k: "deja", v: droite, l: n.l }), env);
            if (!vrai(res)) return res;
            gauche = droite;
          }
          return res;
        }
        case "moins": {
          const v = evaluer(n.e, env);
          if (v.t === "ndarray") return Tab(v.v.map((x) => -x), v.forme.slice());
          if (v.t === "complex") return Cpx(-v.re, -v.im);
          /* « -d » sur un objet : sa méthode __neg__, s'il en a une
             (timedelta, ou une classe du cours qui la définit). */
          if (v.t === "objet") {
            const r = speciale(v, "__neg__", []);
            if (r !== undefined) return r;
          }
          if (!estNombre(v)) throw new ErreurPy("Le moins unaire veut un nombre.", n.l,
            "TypeError", "bad operand type for unary -: '" + typeNom(v) + "'");
          return v.t === "float" ? Flo(-num(v)) : Ent(-num(v));
        }
        case "non": return Bool(!vrai(evaluer(n.e, env)));
        case "et": { const g = evaluer(n.g, env); return vrai(g) ? evaluer(n.d, env) : g; }
        case "ou": { const g = evaluer(n.g, env); return vrai(g) ? g : evaluer(n.d, env); }
        case "bin": return binaire(n.op, evaluer(n.g, env), evaluer(n.d, env), n.l);
        case "comp": return comparer(n.op, evaluer(n.g, env), evaluer(n.d, env), n.l);
        case "dans": {
          const a = evaluer(n.g, env), b = evaluer(n.d, env);
          if (b.t === "str") {
            if (a.t !== "str") throw new ErreurPy("« in » dans une chaîne cherche du texte.", n.l);
            return Bool(b.v.indexOf(a.v) >= 0);
          }
          if (b.t === "list" || b.t === "tuple") return Bool(b.v.some((x) => egal(x, a)));
          if (b.t === "bytes") {
            if (a.t === "bytes") return Bool(texteLatin(b.v).includes(texteLatin(a.v)));
            if (estNombre(a)) return Bool(b.v.includes(num(a)));
            throw new ErreurPy("Dans des octets, on cherche des octets : écris b\"…\" au lieu de \"…\".", n.l, "TypeError",
              "a bytes-like object is required, not '" + typeNom(a) + "'");
          }
          /* Sur un ensemble et un dictionnaire, « in » ne parcourt
             rien : il calcule l'empreinte et regarde si la case est
             prise. C'est pour cela qu'il reste instantané sur un
             million d'éléments, là où une liste les visite tous. Et sur
             un dictionnaire, « in » cherche une CLÉ — pas une valeur. */
          if (b.t === "set") return Bool(b.m.has(empreinte(a, n.l)));
          if (b.t === "dict") return Bool(b.m.has(empreinte(a, n.l)));
          if (b.t === "objet") {
            const r = speciale(b, "__contains__", [a]);
            if (r !== undefined) return Bool(vrai(r));
            return Bool(elements(b, n.l).some((x) => egal(x, a)));
          }
          throw new ErreurPy("« in » veut une chaîne, une liste, un tuple, un "
            + "ensemble ou un dictionnaire à droite.", n.l);
        }
        case "ternaire":
          return vrai(evaluer(n.cond, env)) ? evaluer(n.oui, env) : evaluer(n.non, env);
        /* « is » : le MÊME objet. Pour les valeurs simples — nombres,
           textes, None, booléens — on compare la valeur, ce qui donne la
           même réponse que Python dans tous les cas courants.
           Pour une liste, un dictionnaire ou un ensemble, on compare
           l'identité JavaScript, qui EST l'identité Python. */
        case "memeque": {
          const a = evaluer(n.g, env), b = evaluer(n.d, env);
          if (a.t === "none" || b.t === "none") return Bool(a.t === b.t);
          if (a.t !== b.t) return Bool(false);
          if (a.t === "native") return Bool(a.nom === b.nom);
          if (["list", "dict", "set", "tuple", "objet", "classe", "fonction"].indexOf(a.t) >= 0) {
            return Bool(a === b);
          }
          return Bool(a.v === b.v);
        }
        case "fchaine": {
          let s = "";
          for (const m of n.morceaux) {
            if (m.k === "chaine") { s += m.v; continue; }
            let v = evaluer(m.e, env);
            if (m.conv === "r") v = Str(repr(v));
            if (!m.format) { s += ecrire(v); continue; }
            /* Le format de la f-chaîne est celui de format() : un seul
               code pour les deux écritures. */
            s += formater(v, m.format, n.l);
          }
          return Str(s);
        }
        case "lambda": {
          const f = { t: "fonction", nom: "<lambda>", params: n.params,
                      corps: [{ k: "retour", e: n.corps, l: n.l }], env: portee(env),
                      defauts: n.params.map((p) => (p.defaut ? evaluer(p.defaut, env) : undefined)),
                      id: ++compteurId };
          return f;
        }
        case "comprehension": {
          if (n.genre === "generateur") {
            return { t: "generateur", nom: "<genexpr>", it: genComprehension(n, env), fini: false, id: ++compteurId };
          }
          /* La compréhension a sa propre portée en Python 3 : la
             variable de boucle ne fuit pas. On lui donne donc un
             environnement fils. Plusieurs « for » s'imbriquent dans
             l'ordre où ils sont écrits. */
          const local = { vars: Object.create(null), parent: env };
          const out = [];
          const m = new Map();
          const tour = (k) => {
            if (k === n.clauses.length) {
              if (n.genre === "dico") {
                const cle = evaluer(n.cle, local);
                m.set(empreinte(cle, n.l), { cle, val: evaluer(n.valeur, local) });
              } else if (n.genre === "ensemble") {
                const v = evaluer(n.valeur, local);
                m.set(empreinte(v, n.l), v);
              } else out.push(evaluer(n.valeur, local));
              return;
            }
            const c = n.clauses[k];
            for (const x of elements(evaluer(c.source, local), n.l)) {
              compter(n.l);
              affecterCible(c.cible, x, local, n.l);
              if (c.filtres.every((f) => vrai(evaluer(f, local)))) tour(k + 1);
            }
          };
          tour(0);
          return n.genre === "dico" ? Dic(m) : n.genre === "ensemble" ? Ens(m) : Lst(out);
        }
        case "index": return indexer(evaluer(n.e, env), evaluer(n.i, env), n.l);
        /* a[1, 2], a[:, 0] : les parties entre crochets, en un tuple */
        case "parties": {
          const v = (x) => (x !== null && x !== undefined ? num(evaluer(x, env)) : null);
          return Tup(n.parts.map((p) => (p.tranche ? { t: "tranche", a: v(p.a), b: v(p.b), pas: v(p.pas) }
            : evaluer(p.a, env))));
        }
        case "tranche": {
          const c = evaluer(n.e, env);
          if (c.t === "ndarray") {
            const v = (x) => (x !== null && x !== undefined ? num(evaluer(x, env)) : null);
            return choisirTab(c, [{ tranche: true, a: v(n.a), b: v(n.b), pas: v(n.pas) }], n.l);
          }
          const long = c.t === "str" || c.t === "list" || c.t === "tuple" || c.t === "bytes"
                     ? c.v.length : -1;
          if (long < 0) throw new ErreurPy("Un " + typeNom(c) + " ne se tranche pas.", n.l,
            "TypeError");
          const pasV = n.pas ? num(evaluer(n.pas, env)) : 1;
          if (pasV === 0) throw new ErreurPy("Le pas d'une tranche ne peut pas être nul.", n.l);
          /* Un pas négatif parcourt à l'envers, et les bornes par défaut
             s'inversent avec lui : « mot[::-1] » renverse, et c'est
             l'idiome que tout le monde écrit. */
          let a = n.a !== null && n.a !== undefined ? num(evaluer(n.a, env))
                : (pasV > 0 ? 0 : long - 1);
          let b = n.b !== null && n.b !== undefined ? num(evaluer(n.b, env))
                : (pasV > 0 ? long : -1);
          if (a < 0 && n.a) a += long;
          if (b < 0 && n.b) b += long;
          const el = c.t === "str" ? c.v.split("") : c.v;
          const out = [];
          if (pasV > 0) {
            a = Math.max(0, Math.min(long, a)); b = Math.max(0, Math.min(long, b));
            for (let k = a; k < b; k += pasV) out.push(el[k]);
          } else {
            a = Math.max(-1, Math.min(long - 1, a)); b = Math.max(-1, Math.min(long, b));
            for (let k = a; k > b; k += pasV) out.push(el[k]);
          }
          return c.t === "str" ? Str(out.join("")) : c.t === "bytes" ? Oct(out, c.change) : c.t === "tuple" ? Tup(out) : Lst(out);
        }
        case "attribut": {
          const c = evaluer(n.e, env);
          if (estObjetPy(c)) return attribut(c, n.nom, n.l);
          if ((c.t === "native" || c.t === "natif" || c.t === "fonction") && n.nom === "__name__") return Str(c.nom);
          if ((c.t === "complex" || estNombre(c)) && (n.nom === "real" || n.nom === "imag"))
            return attribut(c, n.nom, n.l);
          return { t: "methode", cible: c, nom: n.nom };
        }
        case "appel": {
          const a = preparerAppel(n, env);
          return "valeur" in a ? a.valeur : appeler(a.f, a.args, a.nommes, n.l, a.nomVu);
        }
      }
      throw new ErreurPy("Expression que je ne sais pas évaluer.", n.l);
    }

    /* JaziraCircuit : une instruction est un générateur. En mode pas à
       pas, il s'arrête AVANT chaque instruction, ce qui laisse le
       simulateur avancer son horloge. Appelé depuis une expression, il est
       vidé d'un trait : l'appel reste atomique, comme une fonction C++. */
    function executerInstruction(n, env) {
      vidange++;
      try { const g = etape(n, env); while (!g.next().done); }
      finally { vidange--; }
    }
    /* Une saisie absente suspend l'instruction : elle est rejouée plus tard. */
    function* rejouer(calcul) {
      for (;;) {
        try { return calcul(); }
        catch (e) {
          if (e !== ATTENTE || !o.pas || vidange) throw e;
          yield ATTENDRE;
        }
      }
    }
    /* JaziraCircuit : await. Une coroutine passe ses arrêts à qui l'attend. */
    const avecAttente = new WeakMap();
    function contientAttente(n) {
      if (!n || typeof n !== "object") return false;
      if (Array.isArray(n)) return n.some(contientAttente);
      if (avecAttente.has(n)) return avecAttente.get(n);
      let r = n.k === "attendre";
      if (!r && n.k !== "lambda" && n.k !== "deja") {
        for (const c in n) if (n[c] && typeof n[c] === "object" && contientAttente(n[c])) { r = true; break; }
      }
      avecAttente.set(n, r);
      return r;
    }
    function* sansAttente(n, env) {
      if (!contientAttente(n)) return n;
      if (Array.isArray(n)) { const out = []; for (const x of n) out.push(yield* sansAttente(x, env)); return out; }
      if (n.k === "attendre") return { k: "deja", v: yield* attendre(yield* evaluerPas(n.e, env), n.l), l: n.l };
      const out = {};
      for (const c in n) out[c] = yield* sansAttente(n[c], env);
      return out;
    }
    function* attendre(v, l) {
      if (!pile.length) throw new ErreurPy("« await » ne s'écrit que dans une fonction « async def ».", l, "SyntaxError");
      if (v.t === "objet") {
        const c = speciale(v, "__await__", []);
        if (c !== undefined) v = c;
      }
      if (v.t !== "generateur" || !v.coroutine) {
        throw new ErreurPy("await attend une fonction async ou une tâche, pas un " + typeNom(v) + ".", l, "TypeError");
      }
      if (v.fini || v.demarre) throw new ErreurPy("Cette coroutine a déjà servi : rappelle la fonction.", l, "RuntimeError",
        "cannot reuse already awaited coroutine");
      v.demarre = true;
      try { return (yield* v.it) || Nul; } finally { v.fini = true; }
    }
    function* calculer(e, env) {
      return yield* evaluerPas(e, env);
    }
    /* JaziraCircuit : un appel rangé dans une expression, comme
       « print(port.readline()) » ou « return lire() ». Il est exécuté pas
       à pas AVANT le reste de l'expression, qui reçoit sa valeur. Sans
       cela, une attente dans la fonction figerait les autres cartes.
       Les compréhensions et les lambdas restent d'un trait. */
    const avecAppel = new WeakMap();
    function contientAppel(n) {
      if (!n || typeof n !== "object" || n.k === "lambda" || n.k === "comprehension" || n.k === "deja") return false;
      if (n.k === "appel") return true;
      if (avecAppel.has(n)) return avecAppel.get(n);
      let r = false;
      if (Array.isArray(n)) r = n.some(contientAppel);
      else for (const c in n) if (n[c] && typeof n[c] === "object" && contientAppel(n[c])) { r = true; break; }
      avecAppel.set(n, r);
      return r;
    }
    /* Chaque morceau est calculé dans l'ordre d'écriture, même sans appel :
       dans « print(x, change_x()) », x est lu avant l'appel. */
    const PORTEURS = new Set(["etoile", "etoile2"]);
    function* poserValeur(x, env) {
      if (!x || typeof x !== "object" || x.k === "deja") return x;
      if (Array.isArray(x)) { const out = []; for (const y of x) out.push(yield* poserValeur(y, env)); return out; }
      if (x.k && !PORTEURS.has(x.k)) return { k: "deja", v: yield* evaluerPas(x, env), l: x.l };
      return yield* poserChamps(x, env);
    }
    function* poserChamps(x, env) {
      const out = Object.assign({}, x);
      for (const c in x) {
        if (c === "morceaux") {
          out[c] = [];
          for (const m of x[c]) out[c].push(m.k === "chaine" ? m : Object.assign({}, m, { e: yield* poserValeur(m.e, env) }));
        } else out[c] = yield* poserValeur(x[c], env);
      }
      return out;
    }
    /* Un appel seul sur sa ligne entre dans la fonction pas à pas. */
    function* evaluerPas(e, env) {
      if (o.pas && !vidange && contientAttente(e)) {
        if (e.k === "attendre") return yield* attendre(yield* evaluerPas(e.e, env), e.l);
        e = yield* sansAttente(e, env);
      }
      if (!o.pas || vidange || !contientAppel(e)) return yield* rejouer(() => evaluer(e, env));
      switch (e.k) {
        case "non": return Bool(!vrai(yield* evaluerPas(e.e, env)));
        case "et": { const g = yield* evaluerPas(e.g, env); return vrai(g) ? yield* evaluerPas(e.d, env) : g; }
        case "ou": { const g = yield* evaluerPas(e.g, env); return vrai(g) ? g : yield* evaluerPas(e.d, env); }
        case "ternaire": return yield* evaluerPas(vrai(yield* evaluerPas(e.cond, env)) ? e.oui : e.non, env);
        case "comparaisons": {
          let gauche = yield* evaluerPas(e.premier, env), res = Bool(true);
          for (const m of e.maillons) {
            const droite = yield* evaluerPas(m.d, env);
            res = evaluer(m.fab({ k: "deja", v: gauche, l: e.l }, { k: "deja", v: droite, l: e.l }), env);
            if (!vrai(res)) return res;
            gauche = droite;
          }
          return res;
        }
        case "appel": {
          const dedans = contientAppel(e.args) || contientAppel(e.nommes);
          if (contientAppel(e.f)) e = Object.assign({}, e, { f: e.f.k === "attribut" ? yield* poserChamps(e.f, env) : yield* poserValeur(e.f, env) });
          if (dedans) e = Object.assign({}, e, { args: yield* poserValeur(e.args, env), nommes: yield* poserValeur(e.nommes, env) });
          break;
        }
        default: e = yield* poserChamps(e, env);
      }
      if (e.k !== "appel") return yield* rejouer(() => evaluer(e, env));
      const a = yield* rejouer(() => preparerAppel(e, env));
      if ("valeur" in a) return a.valeur;
      let f = a.f, args = a.args, soi = null;
      if (f.t === "lie" && f.f.t === "fonction") { soi = f.soi; args = [soi].concat(args); f = f.f; }
      if (f.t === "natif" && f.pas) return yield* f.pas(a.args, a.nommes, e.l);
      if (f.t !== "fonction") return yield* rejouer(() => appeler(a.f, a.args, a.nommes, e.l, a.nomVu));
      if (soi && !f.asynchrone) tenus.push(soi);
      try { return yield* appelerFonctionPas(f, args, a.nommes, e.l); }
      finally { if (soi && !f.asynchrone) tenus.pop(); }
    }
    function* etape(n, env) {
      compter(n.l);
      courant = n;
      if (o.pas && !vidange) { yield n; courant = n; }
      switch (n.k) {
        case "expression": {
          /* Une valeur calculée et jetée : « Connexion("x") » tout seul
             construit un objet que rien ne garde. */
          const v = yield* evaluerPas(n.e, env);
          if (avecDel) ramasser([v], []);
          return;
        }
        case "rien-faire": return;
        case "affecter": {
          let val = yield* evaluerPas(n.val, env);
          if (n.op !== "=") {
            /* L'objet de « self.solde += x » n'est évalué qu'une fois. */
            const c = n.cible;
            const porteur = c.k === "attribut" || c.k === "index" ? evaluer(c.e, env) : null;
            const idx = c.k === "index" ? evaluer(c.i, env) : null;
            const avant = c.k === "nom" ? evaluer(c, env)
              : c.k === "attribut" ? attribut(porteur, c.nom, n.l)
              : indexer(porteur, idx, n.l);
            const op = n.op.slice(0, -1);
            /* « liste += [x] » modifie la liste EN PLACE, comme extend() :
               une autre variable qui la désigne voit le changement. */
            if (op === "+" && avant.t === "list" && val.t === "list") { avant.v.push(...val.v); val = avant; }
            else if (avant.t === "objet" && speciale(avant, "__i" + DUNDER[op] + "__", [val]) !== undefined) {
              val = speciale(avant, "__i" + DUNDER[op] + "__", [val]);
            } else val = binaire(op, avant, val, n.l);
            if (c.k === "nom") poser(env, c.v, val);
            else if (c.k === "attribut") poserAttribut(porteur, c.nom, val, n.l);
            else poserCase(porteur, idx, val, n.l);
            return;
          }
          /* Python affecte dans la portée COURANTE : une affectation dans
             une fonction y crée une locale, même si une globale porte le
             même nom. C'est la règle, et c'est celle qui surprend. */
          affecterCible(n.cible, val, env, n.l);
          for (const c of n.autres || []) affecterCible(c, val, env, n.l);
          return;
        }
        case "si": {
          if (vrai(yield* calculer(n.cond, env))) { for (const s of n.corps) yield* etape(s, env); return; }
          for (const b of n.sinonsi) {
            if (vrai(yield* calculer(b.cond, env))) {
              for (const s of b.corps) yield* etape(s, env);
              return;
            }
          }
          if (n.sinon) for (const s of n.sinon) yield* etape(s, env);
          return;
        }
        case "tantque": {
          /* JaziraCircuit : un tour sans pause compte 1 ms, comme loop() en C++. */
          const tour = o.pas && !vidange && o.tour;
          while (vrai(yield* calculer(n.cond, env))) {
            compter(n.l);
            const avant = tour ? o.tour() : 0;
            let sortir = false;
            try { for (const s of n.corps) yield* etape(s, env); }
            catch (e) {
              if (e instanceof Casser) sortir = true;
              else if (!(e instanceof Suivant)) throw e;
            }
            if (tour) o.tourFini(avant);
            if (sortir) break;
          }
          return;
        }
        case "pour": {
          const src = yield* calculer(n.source, env);
          const el = src.t === "generateur" ? parcourirGen(src, n.l) : elements(src, n.l);
          for (const x of el) {
            compter(n.l);
            affecterCible(n.cible, x, env, n.l);
            try { for (const s of n.corps) yield* etape(s, env); }
            catch (e) {
              if (e instanceof Casser) break;
              if (e instanceof Suivant) continue;
              throw e;
            }
          }
          return;
        }
        /* Une fonction emporte la portée où elle est écrite : c'est ce
           qui permet à une fonction imbriquée — un décorateur — de
           relire les variables de celle qui l'entoure. Ses valeurs par
           défaut sont calculées ICI, une fois, comme en Python. */
        case "def": {
          const f = { t: "fonction", nom: n.nom, params: n.params, corps: n.corps,
                      env: portee(env), id: ++compteurId, estGen: contientYield(n.corps), asynchrone: !!n.asynchrone,
                      defauts: n.params.map((p) => (p.defaut ? evaluer(p.defaut, env) : undefined)) };
          poser(env, n.nom, decorer(f, n, env));
          return;
        }
        case "classe":
          poser(env, n.nom, decorer(creerClasse(n, env), n, env));
          return;
        case "supprimer": {
          for (const c of n.cibles) {
            if (c.k === "nom") {
              if (!(c.v in env.vars)) {
                throw new ErreurPy("« del " + c.v + " » : cette variable n'existe pas ici.",
                  n.l, "NameError");
              }
              const ancien = env.vars[c.v];
              delete env.vars[c.v];
              ramasser([ancien], []);
            } else if (c.k === "attribut") {
              const o = evaluer(c.e, env);
              if (o.t !== "objet" || !(c.nom in o.attrs)) introuvable(o, c.nom, n.l);
              const ancien = o.attrs[c.nom];
              delete o.attrs[c.nom];
              ramasser([ancien], []);
            } else if (c.k === "index") {
              const o = evaluer(c.e, env), idx = evaluer(c.i, env);
              if (o.t === "dict") {
                const k = empreinte(idx, n.l);
                if (!o.m.has(k)) throw new ErreurPy("del : la clé " + repr(idx) + " n'est pas "
                  + "dans le dictionnaire.", n.l, "KeyError");
                const e = o.m.get(k);
                o.m.delete(k);
                ramasser([e.cle, e.val], []);
              } else if (o.t === "list") {
                indexer(o, idx, n.l);                    /* même contrôle de l'indice */
                let k = num(idx); if (k < 0) k += o.v.length;
                ramasser(o.v.splice(k, 1), []);
              } else throw new ErreurPy("del ne retire pas de case d'un " + typeNom(o) + ".", n.l, "TypeError");
            } else {
              const o = evaluer(c.e, env);
              if (o.t !== "list") throw new ErreurPy("del ne coupe qu'une tranche de liste.", n.l, "TypeError");
              /* La tranche est prise sur la liste de ses RANGS : on sait
                 alors exactement quelles cases retirer, doublons compris. */
              const rangs = evaluer(Object.assign({}, c, { e: { k: "constante", v: Lst(o.v.map((_, k) => Ent(k))) } }), env)
                .v.map((x) => x.v).sort((a, b) => b - a);
              const partis = [];
              for (const k of rangs) partis.push(...o.v.splice(k, 1));
              ramasser(partis, []);
            }
          }
          return;
        }
        /* « with » : on entre, on exécute, et l'on SORT quoi qu'il arrive —
           le fichier est fermé même si le bloc lève une erreur. */
        case "avec": {
          const v = yield* calculer(n.e, env);
          let entree = v;
          if (n.asynchrone) {
            const ouvrir = v.t === "objet" ? speciale(v, "__aenter__", []) : undefined;
            if (ouvrir === undefined) throw new ErreurPy("Cet objet ne s'emploie pas avec « async with ».", n.l, "TypeError");
            entree = yield* attendre(ouvrir, n.l);
            if (n.alias) affecterCible(n.alias, entree, env, n.l);
            try { for (const s of n.corps) yield* etape(s, env); }
            finally { yield* attendre(speciale(v, "__aexit__", [Nul, Nul, Nul]), n.l); }
            return;
          }
          if (v.t === "objet") {
            const r = speciale(v, "__enter__", []);
            if (r !== undefined) entree = r;
          }
          if (n.alias) affecterCible(n.alias, entree, env, n.l);
          try {
            for (const s of n.corps) yield* etape(s, env);
          } finally {
            if (v.t === "fichier") v.ouvert = false;
            if (v.t === "objet") speciale(v, "__exit__", [Nul, Nul, Nul]);
          }
          return;
        }
        case "importer": {
          for (const [m, alias] of n.mods) {
            const mod = module(m, n.l);
            if (alias) poser(env, alias, mod);
            else {
              /* « import matplotlib.pyplot » range « matplotlib » ; ici,
                 un seul niveau suffit : on range le module sous son nom
                 de tête, qui donne accès à la suite par un point. */
              const tete = m.split(".")[0];
              poser(env, tete, m.indexOf(".") < 0 ? mod : module(tete, n.l));
            }
          }
          return;
        }
        case "depuis": {
          const mod = module(n.m, n.l);
          if (!n.noms) {
            for (const k of Object.keys(mod.attrs)) if (k[0] !== "_") poser(env, k, mod.attrs[k]);
            return;
          }
          for (const [nom, alias] of n.noms) {
            if (!(nom in mod.attrs)) {
              throw new ErreurPy("Le module « " + n.m + " » n'a pas de « " + nom + " ».",
                n.l, "ImportError");
            }
            poser(env, alias || nom, mod.attrs[nom]);
          }
          return;
        }
        case "globale": case "nonlocale": {
          const cle = n.k === "globale" ? "globales" : "nonlocales";
          if (!env.parent && n.k === "nonlocale") {
            throw new ErreurPy("« nonlocal » ne s'emploie que dans une fonction imbriquée.", n.l);
          }
          env[cle] = env[cle] || new Set();
          for (const nom of n.noms) env[cle].add(nom);
          return;
        }
        case "affirmer":
          if (!vrai(evaluer(n.cond, env))) {
            throw new ErreurPy(n.msg ? ecrire(evaluer(n.msg, env)) : "AssertionError", n.l,
              "AssertionError");
          }
          return;
        case "essayer": {
          let leve = null;
          try {
            for (const s of n.essai) yield* etape(s, env);
          } catch (e) {
            /* L'attente d'une saisie n'est pas une erreur du programme :
               elle interrompt tout, « finally » compris — le programme sera
               rejoué depuis le début avec la saisie en plus. */
            if (e === ATTENTE) throw e;
            /* Les ruptures de flux — return, break, continue — ne sont
               pas des erreurs : elles traversent le try sans être
               attrapées, comme en Python. */
            if (e instanceof Retour || e instanceof Casser || e instanceof Suivant) {
              if (n.enfin) for (const s of n.enfin) yield* etape(s, env);
              throw e;
            }
            if (!e || !e.estPy) {
              if (n.enfin) for (const s of n.enfin) yield* etape(s, env);
              throw e;
            }
            leve = e;
          }
          if (leve) {
            let pris = false;
            for (const p of n.prises) {
              if (!attrape(leve, p.classe)) continue;
              pris = true;
              /* Une exception qu'on a dérivée soi-même se rend telle
                 quelle : « e.code », ses attributs, sa méthode. */
              if (p.alias) {
                poser(env, p.alias, leve.objet || { t: "exception", classe: leve.classe,
                                                    v: leve.python !== undefined ? leve.python : leve.message });
              }
              enTraitement.push(leve);
              try { for (const s of p.corps) yield* etape(s, env); }
              finally {
                enTraitement.pop();
                if (n.enfin) for (const s of n.enfin) yield* etape(s, env);
              }
              return;
            }
            /* Aucun « except » ne correspond : l'erreur continue sa
               route, après le « finally ». C'est le comportement de
               Python, et c'est ce qui permet d'attraper plus haut. */
            if (!pris) {
              if (n.enfin) for (const s of n.enfin) yield* etape(s, env);
              throw leve;
            }
          }
          if (n.sinon) for (const s of n.sinon) yield* etape(s, env);
          if (n.enfin) for (const s of n.enfin) yield* etape(s, env);
          return;
        }
        case "lever": {
          /* « raise » tout seul, dans un « except » : on relance l'erreur
             qu'on est en train de traiter, telle quelle. */
          if (!n.e && enTraitement.length) throw enTraitement[enTraitement.length - 1];
          if (!n.e) throw new ErreurPy("« raise » tout seul ne peut relancer une erreur "
            + "que dans un « except ».", n.l, "RuntimeError");
          let v = evaluer(n.e, env);
          if (v.t === "exception") throw new ErreurPy(v.v, n.l, v.classe);
          /* « raise NotImplementedError » sans parenthèses : la classe
             seule, qu'on fabrique sans message. */
          if (v.t === "native" && FAMILLES[v.nom]) throw new ErreurPy(v.nom, n.l, v.nom);
          if (v.t === "classe") v = instancier(v, [], Object.create(null), n.l);
          if (v.t === "objet" && v.classe.exception) {
            const e = new ErreurPy(ecrire(v) || v.classe.nom, n.l, v.classe.nom);
            e.objet = v;
            e.famille = familleDe(v.classe);
            throw e;
          }
          /* « raise ValueError("message") » : l'appel a été évalué
             comme une fonction native portant le nom de la classe. */
          throw new ErreurPy("On ne lève qu'une exception : ValueError(…), ou une classe "
            + "dérivée d'Exception ; pas un " + typeNom(v) + ".", n.l, "TypeError");
        }
        case "retour": throw new Retour(n.e ? yield* evaluerPas(n.e, env) : Nul);
        case "casser": throw new Casser();
        case "suivant": throw new Suivant();
      }
      throw new ErreurPy("Instruction que je ne sais pas exécuter.", n.l);
    }

    const enTraitement = [];
    /* « if __name__ == "__main__": » — le programme est toujours le
       programme principal ici. */
    global.__name__ = Str("__main__");

    /* JaziraCircuit : chaque instruction sait de quel fichier elle vient. */
    function marquer(liste, fichier) {
      for (const n of liste) {
        if (!n || typeof n !== "object") continue;
        n.fichier = fichier;
        if (o.ligne && n.l) o.ligne(fichier, n.l);
        for (const cle of ["corps", "sinon", "essai", "enfin"]) if (Array.isArray(n[cle])) marquer(n[cle], fichier);
        for (const b of n.sinonsi || []) marquer(b.corps, fichier);
        for (const c of n.prises || []) marquer(c.corps, fichier);
      }
      return liste;
    }
    /* Une erreur Python devient une erreur du simulateur : message,
       ligne et fichier. */
    function traduire(e) {
      if (e && e.traduite) return e;
      let message, ligne = 0, classe = "";
      if (e && e.estPy) { message = e.message; ligne = e.ligne; classe = e.classe; }
      else if (e === ATTENTE) {
        message = "input() attend une ligne du moniteur série. Écris-le seul dans une "
          + "instruction, pas au milieu d'un calcul.";
      } else if (e instanceof Retour) message = "« return » hors d'une fonction.";
      else if (e instanceof Casser || e instanceof Suivant) message = "« break » ou « continue » hors d'une boucle.";
      else if (e instanceof RangeError) message = "Récursion trop profonde : une fonction s'appelle elle-même sans fin.";
      else {
        if (e instanceof Error && e.line === undefined && courant) { e.line = courant.l; e.fichier = courant.fichier; }
        return e;
      }
      const err = new Error((classe && classe !== "Exception" ? classe + " · " : "") + message);
      err.line = ligne || (courant && courant.l) || 0;
      err.fichier = (e && e.fichier) || (courant && courant.fichier) || o.fichier || "main.py";
      err.classe = classe || "";
      err.traduite = true;
      return err;
    }
    /* Le mode pas à pas : l'appelant demande les instructions une à une. */
    function demarrer() {
      const actif = ACTIF;
      let arbre;
      try {
        /* « avant » : les fichiers exécutés d'abord, comme boot.py. */
        arbre = [];
        for (const f of o.avant || []) {
          try { arbre.push(...marquer(analyser(lire(f.source)), f.fichier)); }
          catch (e) { if (e && e.estPy) e.fichier = f.fichier; throw e; }
        }
        arbre.push(...marquer(analyser(lire(src)), o.fichier || "main.py"));
      } catch (e) { throw traduire(e); }
      const env = { vars: global, parent: null };
      const g = (function* () { for (const st of arbre) yield* etape(st, env); })();
      let fini = false;
      const garder = (f) => {
        ACTIF = actif; depuisEtape = 0;
        try { return f(); } catch (e) { throw traduire(e); }
      };
      return {
        /* Exécute jusqu'à l'instruction suivante. Rend son nœud, ATTENDRE
           pendant une saisie, ou null à la fin du programme. */
        suivant() {
          if (fini) return null;
          return garder(() => {
            let r;
            try { r = g.next(); } catch (e) { fini = true; throw e; }
            if (!r.done) return r.value;
            fini = true;
            if (enAttente) { ecrireSortie(enAttente); enAttente = ""; }
            return null;
          });
        },
        /* Appelle une fonction Python d'un trait : une interruption. */
        appeler(f, args) { return garder(() => appeler(f, args || [], Object.create(null), 0)); },
        get fini() { return fini; },
        ATTENDRE,
        /* Les appels en cours d'une tâche, mis de côté quand elle attend. */
        contexte: {
          hauteur: () => [pile.length, enTraitement.length],
          retirer: (h) => [pile.splice(h[0]), enTraitement.splice(h[1])],
          remettre: (c) => { pile.push(...c[0]); enTraitement.push(...c[1]); },
        },
        globales: global,
        /* JaziraCircuit : le débogueur lit les variables et les expressions
           pendant un arrêt. La portée du haut est celle de l'appel en cours. */
        portees: () => pile.slice().reverse().map((e) => e.vars),
        lire(texte, rang) {
          const e = rang < pile.length ? pile[pile.length - 1 - rang] : env;
          const st = analyser(lire(texte));
          if (st.length !== 1 || st[0].k !== "expression") throw new ErreurPy("Une expression est attendue.", 1);
          return evaluer(st[0].e, e);
        },
        arbre: (texte) => analyser(lire(texte)),
        changer(texte, rang) {
          const e = rang < pile.length ? pile[pile.length - 1 - rang] : env;
          for (const st of analyser(lire(texte))) executerInstruction(st, e);
        },
      };
    }
    if (o.pas) return demarrer();

    try {
      /* Une faute relevée en LISANT le programme, avant qu'il ne tourne,
         est une SyntaxError, comme en Python. */
      let arbre;
      try { arbre = analyser(lire(src)); }
      catch (e) { if (e && e.estPy && e.classe === "Exception") e.classe = "SyntaxError"; throw e; }
      const env = { vars: global, parent: null };
      for (const st of arbre) executerInstruction(st, env);
      /* La fin du programme : Python vide ses variables dans l'ordre où
         elles sont nées, et chaque objet qui n'est plus désigné passe
         par son __del__. */
      if (avecDel) {
        for (const k of Object.keys(global)) {
          const v = global[k];
          delete global[k];
          ramasser([v], []);
        }
      }
      /* Un « print(..., end="") » en dernière instruction laisse une
         ligne commencée : elle doit sortir, sinon le programme perd son
         affichage final. */
      if (enAttente) { sorties.push(enAttente); if (o.sortie) o.sortie(enAttente); enAttente = ""; }
      return { texte: brut, ok: true, sortie: sorties, operations: pas, dessin: ecran };
    } catch (e) {
      if (enAttente) { sorties.push(enAttente); enAttente = ""; }
      if (e === ATTENTE) return { texte: brut, ok: false, attente: true, sortie: sorties };
      if (e instanceof Retour) {
        return { texte: brut, dessin: ecran, ok: false, sortie: sorties,
                 erreur: { message: "« return » hors d'une fonction.", ligne: 0 } };
      }
      if (e instanceof Casser || e instanceof Suivant) {
        return { texte: brut, dessin: ecran, ok: false, sortie: sorties,
                 erreur: { message: "« break » ou « continue » hors d'une boucle.", ligne: 0 } };
      }
      if (e && e.estPy) {
        return { texte: brut, dessin: ecran, ok: false, sortie: sorties,
                 erreur: { message: e.message, ligne: e.ligne, classe: e.classe } };
      }
      if (e instanceof RangeError) {
        return { texte: brut, dessin: ecran, ok: false, sortie: sorties,
                 erreur: { message: "Récursion trop profonde : une fonction s'appelle "
                   + "elle-même sans fin.", ligne: 0 } };
      }
      throw e;
    }
  }

  /* Ce que l'interprète NE fait pas. La liste est affichée dans la page :
     un outil doit savoir se décrire, et celui-ci est un sous-ensemble
     assumé — pas un Python incomplet dont on espère que ça passe. */
  /* Cette liste est AFFICHÉE dans la page : elle doit rester exacte, et
     elle a fondu. Les dictionnaires, les tuples, les ensembles, les
     f-chaînes, les exceptions et les compréhensions sont désormais
     couverts — c'est ce qu'il fallait pour que les programmes
     d'une première année tournent. Ce qui reste absent l'est pour une raison, et la raison
     est dite. */
  const MANQUES = [
    ["les modules", "math, cmath, random, time, datetime, turtle, kandinsky, matplotlib.pyplot et numpy "
      + "sont là, avec leurs fonctions courantes. ion (le clavier) manque : un programme "
      + "d'ici tourne d'une traite, sans attendre de touche."],
    ["le dessin pas à pas", "la tortue est rejouée geste par geste à la fin du programme ; "
      + "kandinsky et matplotlib peignent l'écran d'un coup."],
    ["la fin du programme", "à la toute fin, les __del__ des objets encore vivants passent "
      + "dans l'ordre de leurs variables, pas toujours dans celui de Python."],
  ];

  /* Peindre l'écran d'un programme (kandinsky, turtle, matplotlib) dans
     un <canvas> de la page : les points, puis le texte, puis la tortue. */
  function peindre(canvas, d, options) {
    if (!canvas || !d || !canvas.getContext) return;
    canvas.width = d.largeur; canvas.height = d.hauteur;
    canvas.dataset.anime = "";
    if (options && options.anime && d.journal && d.journal.length > 1 && !d.melange
        && typeof requestAnimationFrame === "function") { rejouer(canvas, d); return; }
    poser(canvas, d, d.px, d.textes, d.tortue);
  }

  /* Rejouer la tortue : un quart de seconde par trait, entre une et
     quatre secondes en tout. À la fin, l'écran exact du programme. */
  function rejouer(canvas, d) {
    const L = d.largeur, H = d.hauteur, px = d.debut.slice();
    let textes = d.textes.slice(0, d.textes0), k = 0, T = null;
    const jeton = String(Math.random());
    canvas.dataset.anime = jeton;
    const pt = (x, y, c) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= L || y >= H) return;
      const i = (y * L + x) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
    };
    const trait = (xa, ya, xb, yb, c, ep) => {
      xa = Math.round(xa); ya = Math.round(ya); xb = Math.round(xb); yb = Math.round(yb);
      if (Math.max(Math.abs(xa), Math.abs(xb), Math.abs(ya), Math.abs(yb)) > 20000) return;
      ep = Math.max(1, Math.round(ep || 1));
      const m = Math.floor((ep - 1) / 2), dx = Math.abs(xb - xa), dy = -Math.abs(yb - ya);
      const sx = xa < xb ? 1 : -1, sy = ya < yb ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        for (let j = 0; j < ep; j++) for (let i = 0; i < ep; i++) pt(xa - m + i, ya - m + j, c);
        if (xa === xb && ya === yb) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; xa += sx; }
        if (e2 <= dx) { err += dx; ya += sy; }
      }
    };
    const nTraits = d.journal.filter((o) => o.k !== "m").length;
    const duree = Math.min(4000, Math.max(1000, nTraits * 250));
    const t0 = Date.now();
    const image = () => {
      if (canvas.dataset.anime !== jeton || !canvas.isConnected) return;
      const but = Math.ceil(d.journal.length * Math.min(1, (Date.now() - t0) / duree));
      for (; k < but; k++) {
        const o = d.journal[k];
        if (o.k === "t") trait(o.xa, o.ya, o.xb, o.yb, o.c, o.ep);
        else if (o.k === "d") {
          const r = o.r;
          for (let j = -Math.ceil(r); j <= Math.ceil(r); j++)
            for (let i = -Math.ceil(r); i <= Math.ceil(r); i++)
              if (i * i + j * j <= r * r + r * 0.6) pt(o.cx + i, o.cy + j, o.c);
        } else if (o.k === "w") { if (d.textes[o.i]) textes = textes.concat([d.textes[o.i]]); }
        else if (o.k === "z") { px.fill(255); textes = []; }
        T = o.T;
      }
      if (k >= d.journal.length) { canvas.dataset.anime = ""; poser(canvas, d, d.px, d.textes, d.tortue); return; }
      poser(canvas, d, px, textes, T);
      requestAnimationFrame(image);
    };
    image();
  }

  function poser(canvas, d, pixels, textes, tortue) {
    const g = canvas.getContext("2d");
    const img = g.createImageData(d.largeur, d.hauteur);
    for (let i = 0, j = 0; i < pixels.length; i += 3, j += 4) {
      img.data[j] = pixels[i]; img.data[j + 1] = pixels[i + 1]; img.data[j + 2] = pixels[i + 2]; img.data[j + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.textBaseline = "top";
    for (const t of textes) {
      const grand = t.taille === "grand", cw = grand ? 10 : 7;
      g.font = (grand ? 15 : 11) + "px ui-monospace, Menlo, monospace";
      g.fillStyle = "rgb(" + t.c.join(",") + ")";
      [...t.s].forEach((ch, k) => g.fillText(ch, t.x + k * cw + (grand ? 1 : 0), t.y + (grand ? 2 : 1)));
    }
    const T = tortue;
    if (T && T.visible) {
      const x = d.largeur / 2 + T.x, y = Math.floor(d.hauteur / 2) - T.y, r = T.cap * Math.PI / 180;
      const pt = (a, l) => [x + l * Math.cos(r + a), y - l * Math.sin(r + a)];
      g.beginPath(); g.moveTo(...pt(0, 6)); g.lineTo(...pt(2.4, 7)); g.lineTo(...pt(-2.4, 7)); g.closePath();
      g.fillStyle = "rgb(" + T.c.join(",") + ")"; g.fill();
    }
  }

  racine.PYMINI = { executer, peindre, MANQUES, version: 2,
    /* JaziraCircuit : de quoi écrire des modules natifs. */
    valeurs: { Oct, texteLatin, octetsUtf8, utf8Octets, Ent, Flo, Str, Bool, Nul, Lst, Tup, Dic, num, estNombre, ecrire, repr, vrai,
               typeNom, empreinte, Erreur: ErreurPy,
               natif: (nom, fn) => ({ t: "natif", nom, fn }) } };
})(typeof window !== "undefined" ? window : globalThis);
