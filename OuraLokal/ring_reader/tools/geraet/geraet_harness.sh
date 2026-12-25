#!/bin/bash

B=${OURA_BUNDLE:-com.example.ringreader}
pm() { pymobiledevice3 "$@" 2> >(grep -v "RequestsDependencyWarning\|warnings.warn" >&2); }
case "$1" in
  an)  : > /tmp/oura_devharness; pm apps push "$B" /tmp/oura_devharness Documents/oura_devharness && echo "✓ Flag gesetzt — App auf dem iPhone beenden und neu öffnen; danach geraet_cmd.sh nutzbar, Konsole in Documents/oura_console.log" ;;
  aus) pm apps rm "$B" Documents/oura_devharness; pm apps rm "$B" Documents/oura_console.log; echo "✓ Flag entfernt (nach Neustart inert)" ;;
  *)   echo "Nutzung: $0 an|aus"; exit 1 ;;
esac
