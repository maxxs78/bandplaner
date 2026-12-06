#!/bin/sh
set -e

# Läuft als root: benannte Docker-Volumes (Datenbank, Song-/Band-Dateien,
# Profil-/Bandbilder) behalten dauerhaft den Eigentümer ihrer allerersten
# Initialisierung, auch nach einem Image-Rebuild mit anderen Rechten im
# Image selbst. Deshalb hier bei jedem Start reparieren, statt sich auf den
# einmaligen "chown" im Dockerfile zu verlassen.
echo "Bandplaner: repariere Dateirechte der persistenten Volumes…"
chown -R nextjs:nodejs /data /app/storage /app/public/uploads

# Ein im Admin-Bereich vorgemerktes Server-Restore wird hier eingespielt -
# vor den Migrationen, damit auch aeltere Backups auf den aktuellen Stand
# gebracht werden. Ohne Vormerkung tut das Skript nichts.
echo "Bandplaner: pruefe auf vorgemerktes Server-Restore…"
# Ein Fehler hier darf den Start nicht verhindern (set -e) - das Ergebnis
# steht in storage/backups/last-restore.json und im Admin-Bereich.
su nextjs -s /bin/sh -c "node scripts/apply-pending-restore.mjs"   || echo "Bandplaner: WARNUNG - Server-Restore-Skript fehlgeschlagen, starte trotzdem."

echo "Bandplaner: wende ausstehende Datenbank-Migrationen an…"
su nextjs -s /bin/sh -c "npx prisma migrate deploy"

echo "Bandplaner: starte Server…"
exec su nextjs -s /bin/sh -c "exec npm start"
