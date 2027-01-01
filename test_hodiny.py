# -*- coding: utf-8 -*-
"""Posune v testech hodiny prohlížeče na pevný den, aby výsledek nezávisel na dnešku.

Jiný den:  DATUM=2027-01-01 python test-proklikani.py
"""
import os

DATUM = os.environ.get("DATUM", "2026-09-20")


def nastav(ctx, datum=None):
    ctx.add_init_script("""(function () {
      var P = Date, posun = new P('%sT12:00:00').getTime() - P.now();
      function D() {
        if (!(this instanceof D)) return new D().toString();
        var a = arguments;
        return a.length ? Reflect.construct(P, a, new.target) : new P(P.now() + posun);
      }
      D.prototype = P.prototype; D.parse = P.parse; D.UTC = P.UTC;
      D.now = function () { return P.now() + posun; };
      window.Date = D;
    })();""" % (datum or DATUM))
