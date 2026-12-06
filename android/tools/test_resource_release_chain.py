"""Real RSA signing, staging and deployment across successive isolated releases."""
import unittest,tempfile,subprocess,sys,json
from pathlib import Path
TOOLS=Path(__file__).resolve().parent
class Chain(unittest.TestCase):
    def test_chain(self):
        with tempfile.TemporaryDirectory() as tmp:
            t=Path(tmp);repo=t/"repo";repo.mkdir();source=t/"source"
            ui=source/"assets/navigation/a.png";ui.parent.mkdir(parents=True);ui.write_bytes(b"ui")
            audio=source/"assets/audio/a.mp3";audio.parent.mkdir();audio.write_bytes(b"audio1")
            key=t/"key.pem";pub=t/"public.der"
            subprocess.run(["openssl","genpkey","-algorithm","RSA","-pkeyopt","rsa_keygen_bits:2048","-out",str(key)],check=True,capture_output=True)
            subprocess.run(["openssl","pkey","-in",str(key),"-pubout","-outform","DER","-out",str(pub)],check=True)
            head=repo/"resource-updates/118/manifest.json"
            def stage(n,label,ok=True):
                out=t/label
                run=subprocess.run([sys.executable,str(TOOLS/"publish_resources.py"),"--source",str(source),"0.17.6","118",str(n),str(key),str(pub),str(out),"--previous",str(head)],capture_output=True,text=True)
                self.assertEqual(run.returncode==0,ok,run.stdout+run.stderr)
                return out
            def deploy(n,out,ok=True):
                run=subprocess.run([sys.executable,str(TOOLS/"deploy_resources.py"),str(out/"resource-updates"),str(repo),"118",str(n),str(pub)],capture_output=True,text=True)
                self.assertEqual(run.returncode==0,ok,run.stdout+run.stderr)
            one=stage(1,"one");deploy(1,one)
            j1=json.loads(head.read_bytes());self.assertIsNone(j1["predecessor"])
            audio.write_bytes(b"audio2")
            two=stage(2,"two");stale=stage(3,"stale");deploy(2,two)
            j2=json.loads(head.read_bytes())
            self.assertEqual(j2["modules"]["audio"]["version"],2)
            self.assertEqual(j2["modules"]["ui"],j1["modules"]["ui"])
            self.assertEqual(j2["predecessor"]["resourceVersion"],1)
            deploy(3,stale,False)
            self.assertEqual(json.loads(head.read_bytes()),j2)
            ui.unlink();three=stage(3,"three");deploy(3,three)
            j3=json.loads(head.read_bytes());self.assertEqual(j3["modules"]["ui"]["version"],2)
            self.assertEqual(j3["modules"]["audio"],j2["modules"]["audio"])
            signature=head.with_name("manifest.sig");signature.write_bytes(b"bad")
            stage(4,"bad-history",False)
if __name__=="__main__":unittest.main()
