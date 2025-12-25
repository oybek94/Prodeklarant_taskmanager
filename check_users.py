import paramiko
import sys

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())

try:
    ssh.connect('138.249.7.15', username='root', password='***REMOVED***')
    
    # Check users in database
    print("Database'dagi user'lar:")
    stdin, stdout, stderr = ssh.exec_command('cd /var/www/app/backend && docker compose exec -T db psql -U app -d prodeklarant -c "SELECT id, name, email, role::text FROM \\"User\\" ORDER BY name;"')
    output = stdout.read().decode('utf-8', errors='replace')
    errors = stderr.read().decode('utf-8', errors='replace')
    
    sys.stdout.buffer.write(output.encode('utf-8', errors='replace'))
    if errors:
        sys.stderr.buffer.write(errors.encode('utf-8', errors='replace'))
    
finally:
    ssh.close()

