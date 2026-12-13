// Minimal dependency-free WebSocket (RFC 6455, text frames) so the server needs no npm install.
import crypto from 'crypto';
export function upgrade(req,socket,onMessage,onClose){
  const key=req.headers['sec-websocket-key'];if(!key)return socket.destroy();
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+crypto.createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');
  let buf=Buffer.alloc(0);
  const conn={send(o){if(socket.destroyed)return;const p=Buffer.from(JSON.stringify(o)),n=p.length;let h;
      if(n<126)h=Buffer.from([0x81,n]);else if(n<65536){h=Buffer.alloc(4);h[0]=0x81;h[1]=126;h.writeUInt16BE(n,2)}else{h=Buffer.alloc(10);h[0]=0x81;h[1]=127;h.writeBigUInt64BE(BigInt(n),2)}
      socket.write(Buffer.concat([h,p]))},close(){socket.destroy()}};
  socket.on('data',d=>{buf=Buffer.concat([buf,d]);if(buf.length>1<<20)return socket.destroy();
    for(;;){if(buf.length<2)return;const op=buf[0]&15;let len=buf[1]&127,off=2;
      if(len===126){if(buf.length<4)return;len=buf.readUInt16BE(2);off=4}else if(len===127){if(buf.length<10)return;len=Number(buf.readBigUInt64BE(2));off=10}
      if(!(buf[1]&128))return socket.destroy();if(buf.length<off+4+len)return;
      const m=buf.subarray(off,off+4),pl=Buffer.from(buf.subarray(off+4,off+4+len));for(let i=0;i<len;i++)pl[i]^=m[i&3];buf=buf.subarray(off+4+len);
      if(op===8)return socket.end();if(op===9){socket.write(Buffer.from([0x8a,0]));continue}
      if(op===1){let j;try{j=JSON.parse(pl.toString())}catch{continue}onMessage(j)}}});
  socket.on('close',()=>onClose());socket.on('error',()=>{});return conn;
}
