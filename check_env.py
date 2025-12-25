import paramiko
import sys

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())

try:
    ssh.connect('138.249.7.15', username='root', password='***REMOVED***')
    
    # Check environment variables
    print("Checking backend .env file...")
    stdin, stdout, stderr = ssh.exec_command('cd /var/www/app/backend && cat .env | grep -E "(NODE_ENV|ALLOWED_ORIGINS)"')
    output = stdout.read().decode('utf-8', errors='replace')
    errors = stderr.read().decode('utf-8', errors='replace')
    
    sys.stdout.buffer.write(output.encode('utf-8', errors='replace'))
    if errors:
        sys.stderr.buffer.write(errors.encode('utf-8', errors='replace'))
    
finally:
    ssh.close()

