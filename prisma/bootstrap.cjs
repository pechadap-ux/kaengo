const {PrismaClient}=require('@prisma/client')
const bcrypt=require('bcryptjs')
const db=new PrismaClient()
async function init(){
 const email=(process.env.ADMIN_EMAIL||'').trim().toLowerCase(),password=process.env.ADMIN_PASSWORD||''
 if(!email.includes('@')||password.length<16||Buffer.byteLength(password)>72)throw Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (16+ characters, max 72 bytes)')
 const passwordHash=await bcrypt.hash(password,12)
 await db.$transaction(async prisma=>{
  // 1. Seed Roles (Dynamic RBAC)
  const rolesData = [
    {
      name: "Super Admin",
      slug: "super-admin",
      color: "#0F172A",
      description: "ผู้ดูแลระบบสูงสุด สามารถจัดการทุกโมดูล ยศ และสิทธิ์ทั้งหมด",
      isSystem: true,
      permissions: JSON.stringify(["*"]),
    },
    {
      name: "เจ้าหน้าที่ตรวจสอบ MOU",
      slug: "mou-officer",
      color: "#2563EB",
      description: "ตรวจสอบคำขอ MOU อนุมัติ Verified Partner และจัดการข้อมูลซ้ำซ้อน",
      isSystem: true,
      permissions: JSON.stringify([
        "admin:access",
        "events:read",
        "events:edit",
        "events:import",
        "duplicates:resolve",
        "mou:review",
        "hotels:manage",
        "hotels:verify",
      ]),
    },
    {
      name: "พาร์ทเนอร์ภาครัฐ (Government MOU)",
      slug: "partner-government",
      color: "#0D9488",
      description: "หน่วยงานภาครัฐที่ผ่าน MOU ได้รับสิทธิ์ Open API ระดับภาครัฐและรายงานจังหวัด",
      isSystem: true,
      permissions: JSON.stringify([
        "events:read",
        "events:create",
        "apikeys:manage",
        "api:tier_private",
        "api:tier_government",
      ]),
    },
    {
      name: "พาร์ทเนอร์ภาคเอกชน (Private MOU)",
      slug: "partner-private",
      color: "#D97706",
      description: "ผู้จัดงานภาคเอกชนที่ผ่าน MOU ได้รับสิทธิ์ Open API วิเคราะห์ช่วงจัดงาน",
      isSystem: true,
      permissions: JSON.stringify([
        "events:read",
        "events:create",
        "apikeys:manage",
        "api:tier_private",
      ]),
    },
    {
      name: "โรงแรมพาร์ทเนอร์ (Partner Hotel)",
      slug: "partner-hotel",
      color: "#10B981",
      description: "โรงแรมที่เปิดเผยข้อมูลและผ่าน MOU ได้แสดงป้าย Verified Partner",
      isSystem: true,
      permissions: JSON.stringify(["events:read", "hotels:manage"]),
    },
    {
      name: "สมาชิกทั่วไป",
      slug: "member",
      color: "#64748B",
      description: "ผู้ใช้งานทั่วไปที่เข้าสู่ระบบเพื่อติดตามคำขอหรือบันทึกกิจกรรม",
      isSystem: true,
      permissions: JSON.stringify(["events:read"]),
    },
  ];

  const rolesMap = {};
  for (const r of rolesData) {
    const role = await prisma.role.upsert({
      where: { slug: r.slug },
      update: {},
      create: r,
    });
    rolesMap[r.slug] = role.id;
  }

  // 3. Seed Khon Kaen Districts
  const districtsData = [
    { slug: "mueang-khon-kaen", nameTh: "เมืองขอนแก่น", nameEn: "Mueang Khon Kaen", lat: 16.4322, lng: 102.8236, svgPathId: "dist-mueang" },
    { slug: "chum-phae", nameTh: "ชุมแพ", nameEn: "Chum Phae", lat: 16.5442, lng: 102.0994, svgPathId: "dist-chumphae" },
    { slug: "phu-wiang", nameTh: "ภูเวียง", nameEn: "Phu Wiang", lat: 16.6578, lng: 102.3858, svgPathId: "dist-phuwiang" },
    { slug: "ban-phai", nameTh: "บ้านไผ่", nameEn: "Ban Phai", lat: 16.0598, lng: 102.7308, svgPathId: "dist-banphai" },
    { slug: "nam-phong", nameTh: "น้ำพอง", nameEn: "Nam Phong", lat: 16.7047, lng: 102.8528, svgPathId: "dist-namphong" },
    { slug: "ubonratana", nameTh: "อุบลรัตน์", nameEn: "Ubolratana", lat: 16.7589, lng: 102.6344, svgPathId: "dist-ubonratana" },
    { slug: "phon", nameTh: "พล", nameEn: "Phon", lat: 15.8161, lng: 102.5989, svgPathId: "dist-phon" },
    { slug: "kranuan", nameTh: "กระนวน", nameEn: "Kranuan", lat: 16.7069, lng: 103.0792, svgPathId: "dist-kranuan" },
    { slug: "nong-ruea", nameTh: "หนองเรือ", nameEn: "Nong Ruea", lat: 16.4944, lng: 102.4339, svgPathId: "dist-nongruea" },
    { slug: "mancha-khiri", nameTh: "มัญจาคีรี", nameEn: "Mancha Khiri", lat: 16.1394, lng: 102.5364, svgPathId: "dist-mancha" },
  ];

  const distMap = {};
  for (const d of districtsData) {
    const dist = await prisma.district.upsert({
      where: { slug: d.slug },
      update: {},
      create: d,
    });
    distMap[d.slug] = dist.id;
  }

 const role=await prisma.role.findUniqueOrThrow({where:{slug:'super-admin'}})
 if(!JSON.parse(role.permissions).includes('*'))throw Error('Review admin permissions')
 await prisma.user.create({data:{email,passwordHash,fullName:'KAEN GO Admin',roleId:role.id}})
 })
}
init().finally(()=>db.$disconnect())
