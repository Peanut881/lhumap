using Microsoft.Data.SqlClient;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();
// V6 本機教學防護：管理 API 不允許非 loopback 來源；正式部署仍需登入、角色及 CSRF 防護。
app.Use(async (context,next) => {
 if(context.Request.Path.StartsWithSegments("/api/admin") &&
    (context.Connection.RemoteIpAddress is null || !System.Net.IPAddress.IsLoopback(context.Connection.RemoteIpAddress))) {
    context.Response.StatusCode=403;
    await context.Response.WriteAsync("管理 API 僅限本機測試"); return;
 }
 await next();
});
app.UseDefaultFiles();
app.UseStaticFiles();

app.MapGet("/api/health", () => Results.Ok(new { status = "running", database = "check /api/buildings" }));

app.MapGet("/api/buildings", async (IConfiguration config, ILogger<Program> log) =>
{
    var connectionString = config.GetConnectionString("CampusDb");
    if (string.IsNullOrWhiteSpace(connectionString))
        return Results.Problem("尚未設定 CampusDb 連線字串", statusCode: 503);
    try
    {
        var items = new List<object>();
        await using var connection = new SqlConnection(connectionString);
        await connection.OpenAsync();
        await using var command = new SqlCommand("SELECT Code, Name, IsDormitory, InteriorEnabled FROM dbo.Buildings ORDER BY Code", connection);
        await using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
            items.Add(new { code = reader.GetString(0), name = reader.GetString(1), isDormitory = reader.GetBoolean(2), interiorEnabled = reader.GetBoolean(3) });
        return Results.Ok(items);
    }
    catch (SqlException ex)
    {
        log.LogError(ex, "無法讀取校園資料庫");
        return Results.Problem("SQL Server 連線或查詢失敗，請確認資料庫與連線字串", statusCode: 503);
    }
});

app.MapGet("/api/buildings/{code}/floors", async (string code, IConfiguration config, ILogger<Program> log) =>
{
    try
    {
        var result = new List<object>();
        await using var connection = new SqlConnection(config.GetConnectionString("CampusDb"));
        await connection.OpenAsync();
        const string sql = "SELECT f.FloorID, f.FloorNumber, f.FloorLabel, f.IsVerified FROM dbo.Floors f INNER JOIN dbo.Buildings b ON b.BuildingID=f.BuildingID WHERE b.Code=@code AND b.InteriorEnabled=1 ORDER BY f.FloorNumber";
        await using var command = new SqlCommand(sql, connection);
        command.Parameters.AddWithValue("@code", code);
        await using var reader = await command.ExecuteReaderAsync();
        while(await reader.ReadAsync()) result.Add(new { floorId=reader.GetInt32(0), floorNumber=reader.GetInt32(1), floorLabel=reader.GetString(2), isVerified=reader.GetBoolean(3) });
        return Results.Ok(result);
    }
    catch(SqlException ex) { log.LogError(ex, "樓層查詢失敗"); return Results.Problem("樓層資料查詢失敗",statusCode:503); }
});



// V5: 樓層與空間管理 API。此版管理端僅供 localhost 教學測試，未加入身分驗證。
// 不可直接對外網公開管理端點。
app.MapGet("/api/floors/{floorId:int}/spaces", async (int floorId, IConfiguration config) =>
{
    var items = new List<object>();
    await using var cn = new SqlConnection(config.GetConnectionString("CampusDb"));
    await cn.OpenAsync();
    await using var cmd = new SqlCommand(
      "SELECT SpaceID,RoomCode,Name,SpaceType,VerificationStatus,X,Z FROM dbo.Spaces WHERE FloorID=@id ORDER BY RoomCode,Name", cn);
    cmd.Parameters.AddWithValue("@id", floorId);
    await using var r = await cmd.ExecuteReaderAsync();
    while(await r.ReadAsync()) items.Add(new {spaceId=r.GetInt32(0),roomCode=r.IsDBNull(1)?"":r.GetString(1),
       name=r.GetString(2),spaceType=r.GetString(3),verificationStatus=r.GetString(4),
       x=r.IsDBNull(5)?(double?)null:r.GetDouble(5),z=r.IsDBNull(6)?(double?)null:r.GetDouble(6)});
    return Results.Ok(items);
});
app.MapGet("/api/spaces/search", async (string? q, IConfiguration config) =>
{
    var items = new List<object>();
    await using var cn = new SqlConnection(config.GetConnectionString("CampusDb"));
    await cn.OpenAsync();
    const string sql = @"SELECT TOP 100 s.SpaceID,s.RoomCode,s.Name,s.SpaceType,s.VerificationStatus,
     f.FloorID,f.FloorNumber,b.Code,b.Name
     FROM dbo.Spaces s JOIN dbo.Floors f ON f.FloorID=s.FloorID
     JOIN dbo.Buildings b ON b.BuildingID=f.BuildingID
     WHERE b.IsDormitory=0 AND (s.RoomCode LIKE @q OR s.Name LIKE @q)
     ORDER BY b.Code,f.FloorNumber,s.RoomCode";
    await using var cmd = new SqlCommand(sql,cn);
    cmd.Parameters.AddWithValue("@q","%"+(q??"").Trim()+"%");
    await using var r=await cmd.ExecuteReaderAsync();
    while(await r.ReadAsync()) items.Add(new {spaceId=r.GetInt32(0),roomCode=r.IsDBNull(1)?"":r.GetString(1),
      name=r.GetString(2),spaceType=r.GetString(3),verificationStatus=r.GetString(4),
      floorId=r.GetInt32(5),floorNumber=r.GetInt32(6),buildingCode=r.GetString(7),buildingName=r.GetString(8)});
    return Results.Ok(items);
});
app.MapPost("/api/admin/buildings/{code}/floors", async (string code, FloorInput input, IConfiguration config) =>
{
    if(input.FloorNumber < -5 || input.FloorNumber > 100) return Results.BadRequest("樓層超出允許範圍");
    var label = $"{input.FloorNumber}F";
    await using var cn=new SqlConnection(config.GetConnectionString("CampusDb")); await cn.OpenAsync();
    const string sql=@"INSERT INTO dbo.Floors(BuildingID,FloorNumber,FloorLabel,IsVerified)
      SELECT BuildingID,@num,@label,0 FROM dbo.Buildings WHERE Code=@code AND InteriorEnabled=1
      AND NOT EXISTS(SELECT 1 FROM dbo.Floors WHERE BuildingID=dbo.Buildings.BuildingID AND FloorNumber=@num);
      SELECT @@ROWCOUNT;";
    await using var cmd=new SqlCommand(sql,cn);
    cmd.Parameters.AddWithValue("@code",code.ToUpperInvariant());
    cmd.Parameters.AddWithValue("@num",input.FloorNumber);
    cmd.Parameters.AddWithValue("@label",label);
    try { var count=Convert.ToInt32(await cmd.ExecuteScalarAsync()); return count==1?Results.Ok(new {message="樓層已新增（待確認）"}):Results.Conflict(new {message="樓層已存在，或建築不允許室內資料"}); }
    catch(SqlException) {return Results.Problem("新增樓層失敗",statusCode:500);}
});
app.MapPost("/api/admin/floors/{floorId:int}/spaces", async (int floorId, SpaceInput input, IConfiguration config) =>
{
    if(string.IsNullOrWhiteSpace(input.Name) || input.Name.Length>150 || input.RoomCode?.Length>30 || input.SpaceType?.Length>40)
      return Results.BadRequest("空間名稱必填，欄位長度不可超過限制");
    await using var cn=new SqlConnection(config.GetConnectionString("CampusDb"));await cn.OpenAsync();
    const string sql=@"INSERT INTO dbo.Spaces(FloorID,RoomCode,Name,SpaceType,VerificationStatus)
      SELECT f.FloorID,@room,@name,@type,N'待確認' FROM dbo.Floors f
      JOIN dbo.Buildings b ON b.BuildingID=f.BuildingID WHERE f.FloorID=@id AND b.InteriorEnabled=1;
      SELECT @@ROWCOUNT;";
    await using var cmd=new SqlCommand(sql,cn);
    cmd.Parameters.AddWithValue("@id",floorId);
    cmd.Parameters.AddWithValue("@room",(object?)input.RoomCode?.Trim()??DBNull.Value);
    cmd.Parameters.AddWithValue("@name",input.Name.Trim());
    cmd.Parameters.AddWithValue("@type",string.IsNullOrWhiteSpace(input.SpaceType)?"其他":input.SpaceType.Trim());
    try {var count=Convert.ToInt32(await cmd.ExecuteScalarAsync());return count==1?Results.Ok(new {message="空間已新增（待確認）"}):Results.NotFound();}
    catch(SqlException){return Results.Problem("新增空間失敗",statusCode:500);}
});
app.MapPut("/api/admin/spaces/{spaceId:int}", async (int spaceId, SpaceInput input, IConfiguration config) =>
{
    if(string.IsNullOrWhiteSpace(input.Name) || input.Name.Length>150 || input.RoomCode?.Length>30 || input.SpaceType?.Length>40)
       return Results.BadRequest("空間名稱必填，欄位長度不可超過限制");
    await using var cn=new SqlConnection(config.GetConnectionString("CampusDb"));await cn.OpenAsync();
    const string sql=@"UPDATE s SET RoomCode=@room,Name=@name,SpaceType=@type,VerificationStatus=N'待確認'
      FROM dbo.Spaces s JOIN dbo.Floors f ON f.FloorID=s.FloorID JOIN dbo.Buildings b ON b.BuildingID=f.BuildingID
      WHERE s.SpaceID=@id AND b.InteriorEnabled=1; SELECT @@ROWCOUNT;";
    await using var cmd=new SqlCommand(sql,cn);
    cmd.Parameters.AddWithValue("@id",spaceId);
    cmd.Parameters.AddWithValue("@room",(object?)input.RoomCode?.Trim()??DBNull.Value);
    cmd.Parameters.AddWithValue("@name",input.Name.Trim());
    cmd.Parameters.AddWithValue("@type",string.IsNullOrWhiteSpace(input.SpaceType)?"其他":input.SpaceType.Trim());
    try {var count=Convert.ToInt32(await cmd.ExecuteScalarAsync());return count==1?Results.Ok(new {message="空間已更新，狀態改為待確認"}):Results.NotFound();}
    catch(SqlException){return Results.Problem("修改空間失敗",statusCode:500);}
});
app.MapPut("/api/admin/buildings/{code}", async (string code, BuildingInput input, IConfiguration config) =>
{
    if(string.IsNullOrWhiteSpace(input.Name) || input.Name.Length>150)return Results.BadRequest("大樓名稱不可空白或超過150字");
    await using var cn=new SqlConnection(config.GetConnectionString("CampusDb"));await cn.OpenAsync();
    await using var cmd=new SqlCommand("UPDATE dbo.Buildings SET Name=@name WHERE Code=@code; SELECT @@ROWCOUNT;",cn);
    cmd.Parameters.AddWithValue("@code",code.ToUpperInvariant());
    cmd.Parameters.AddWithValue("@name",input.Name.Trim());
    return Convert.ToInt32(await cmd.ExecuteScalarAsync())==1?Results.Ok(new {message="大樓名稱已更新"}):Results.NotFound();
});
app.MapDelete("/api/admin/spaces/{spaceId:int}", async (int spaceId, IConfiguration config) => {
    await using var cn=new SqlConnection(config.GetConnectionString("CampusDb")); await cn.OpenAsync();
    await using var cmd=new SqlCommand(@"DELETE s FROM dbo.Spaces s
      JOIN dbo.Floors f ON f.FloorID=s.FloorID
      JOIN dbo.Buildings b ON b.BuildingID=f.BuildingID
      WHERE s.SpaceID=@id AND b.InteriorEnabled=1 AND s.VerificationStatus=N'待確認';
      SELECT @@ROWCOUNT;",cn);
    cmd.Parameters.AddWithValue("@id",spaceId);
    try {var n=Convert.ToInt32(await cmd.ExecuteScalarAsync());return n==1?Results.Ok(new {message="已刪除待確認空間"}):Results.Conflict(new {message="不存在或非待確認資料；禁止刪除已確認資料"});}
    catch(SqlException){return Results.Problem("刪除失敗",statusCode:500);}
});
// V15 panorama APIs. Local-only write endpoints; do not expose without authentication.
app.MapGet("/api/panoramas", async (IConfiguration cfg) => {
    var scenes=new List<object>();
    await using var cn=new SqlConnection(cfg.GetConnectionString("CampusDb"));await cn.OpenAsync();
    await using var cmd=new SqlCommand("SELECT SceneID,SceneCode,SceneName,BuildingCode,ImagePath,SourceType,SourceCredit,LicenseNote,IsPublished FROM dbo.PanoramaScenes ORDER BY SceneCode",cn);
    await using var r=await cmd.ExecuteReaderAsync();
    while(await r.ReadAsync())scenes.Add(new {id=r.GetInt32(0),code=r.GetString(1),name=r.GetString(2),building=r.IsDBNull(3)?null:r.GetString(3),image=r.IsDBNull(4)?null:r.GetString(4),source=r.GetString(5),credit=r.IsDBNull(6)?null:r.GetString(6),license=r.IsDBNull(7)?null:r.GetString(7),published=r.GetBoolean(8)});
    return Results.Ok(scenes);
});
app.MapGet("/api/panoramas/links", async (IConfiguration cfg) => {
    var links=new List<object>();
    await using var cn=new SqlConnection(cfg.GetConnectionString("CampusDb"));await cn.OpenAsync();
    await using var cmd=new SqlCommand("SELECT LinkID,FromSceneID,ToSceneID,Yaw,Pitch FROM dbo.PanoramaLinks ORDER BY LinkID",cn);
    await using var r=await cmd.ExecuteReaderAsync();
    while(await r.ReadAsync())links.Add(new {id=r.GetInt32(0),from=r.GetInt32(1),to=r.GetInt32(2),yaw=r.GetDouble(3),pitch=r.GetDouble(4)});
    return Results.Ok(links);
});
app.MapPost("/api/admin/panoramas/{id:int}/upload", async (int id, HttpRequest req, IConfiguration cfg, IWebHostEnvironment env) => {
    if(!req.HasFormContentType)return Results.BadRequest("需要 multipart/form-data");
    var form=await req.ReadFormAsync();var file=form.Files.GetFile("photo");
    if(file is null || file.Length==0 || file.Length>25*1024*1024)return Results.BadRequest("請上傳 25MB 以下的 JPEG 或 PNG 全景照片");
    var ext=Path.GetExtension(file.FileName).ToLowerInvariant();
    if(ext is not (".jpg" or ".jpeg" or ".png"))return Results.BadRequest("只接受 JPEG/PNG");
    var signature=new byte[8];await using(var check=file.OpenReadStream()){if(await check.ReadAsync(signature)!=8)return Results.BadRequest("檔案無效");}
    bool jpeg=signature[0]==0xff&&signature[1]==0xd8&&signature[2]==0xff;
    bool png=signature.SequenceEqual(new byte[]{137,80,78,71,13,10,26,10});
    if((ext==".png"&&!png)||(ext!=".png"&&!jpeg))return Results.BadRequest("檔案格式與副檔名不符");
    string source=form["source"].ToString().Trim(),credit=form["credit"].ToString().Trim(),license=form["license"].ToString().Trim();
    if(source is not ("自攝" or "校方授權" or "開放授權"))return Results.BadRequest("請選擇來源類型");
    if(source!="自攝"&&(credit.Length==0||license.Length==0))return Results.BadRequest("外部照片必須填寫來源及授權紀錄");
    if(credit.Length>300||license.Length>500)return Results.BadRequest("授權欄位過長");
    await using var cn=new SqlConnection(cfg.GetConnectionString("CampusDb"));await cn.OpenAsync();
    await using var exists=new SqlCommand("SELECT COUNT(*) FROM dbo.PanoramaScenes WHERE SceneID=@id",cn);exists.Parameters.AddWithValue("@id",id);
    if(Convert.ToInt32(await exists.ExecuteScalarAsync())==0)return Results.NotFound();
    var dir=Path.Combine(env.WebRootPath,"panoramas");Directory.CreateDirectory(dir);
    var filename=Guid.NewGuid().ToString("N")+(png?".png":".jpg");var dest=Path.Combine(dir,filename);
    await using(var stream=File.Create(dest))await file.CopyToAsync(stream);
    var imagePath="/panoramas/"+filename;
    await using var cmd=new SqlCommand("UPDATE dbo.PanoramaScenes SET ImagePath=@path,SourceType=@source,SourceCredit=@credit,LicenseNote=@license,IsPublished=1 WHERE SceneID=@id",cn);
    cmd.Parameters.AddWithValue("@id",id);cmd.Parameters.AddWithValue("@path",imagePath);cmd.Parameters.AddWithValue("@source",source);
    cmd.Parameters.AddWithValue("@credit",credit);cmd.Parameters.AddWithValue("@license",license);await cmd.ExecuteNonQueryAsync();
    return Results.Ok(new {image=imagePath,message="照片已上傳。請確認是 2:1 等距柱狀全景圖；一般照片不適合 360 度顯示。"});
}).DisableAntiforgery();
app.MapPost("/api/admin/panoramas/links",async (PanoramaLinkInput input,IConfiguration cfg)=>{
    if(input.From==input.To||input.From<=0||input.To<=0||!double.IsFinite(input.Yaw)||!double.IsFinite(input.Pitch)||Math.Abs(input.Pitch)>90)return Results.BadRequest("連線參數不正確");
    await using var cn=new SqlConnection(cfg.GetConnectionString("CampusDb"));await cn.OpenAsync();
    await using var cmd=new SqlCommand(@"IF NOT EXISTS(SELECT 1 FROM dbo.PanoramaLinks WHERE FromSceneID=@from AND ToSceneID=@to)
       INSERT INTO dbo.PanoramaLinks(FromSceneID,ToSceneID,Yaw,Pitch) VALUES(@from,@to,@yaw,@pitch)
       ELSE UPDATE dbo.PanoramaLinks SET Yaw=@yaw,Pitch=@pitch WHERE FromSceneID=@from AND ToSceneID=@to",cn);
    cmd.Parameters.AddWithValue("@from",input.From);cmd.Parameters.AddWithValue("@to",input.To);cmd.Parameters.AddWithValue("@yaw",input.Yaw);cmd.Parameters.AddWithValue("@pitch",input.Pitch);
    try {await cmd.ExecuteNonQueryAsync();return Results.Ok(new {message="街景連線已儲存"});}catch(SqlException){return Results.BadRequest("請確認來源與目的場景存在");}
});
app.MapDelete("/api/admin/panoramas/links/{id:int}",async (int id,IConfiguration cfg)=>{
    await using var cn=new SqlConnection(cfg.GetConnectionString("CampusDb"));await cn.OpenAsync();
    await using var cmd=new SqlCommand("DELETE FROM dbo.PanoramaLinks WHERE LinkID=@id",cn);cmd.Parameters.AddWithValue("@id",id);
    return await cmd.ExecuteNonQueryAsync()>0?Results.Ok():Results.NotFound();
});

app.Run();
record FloorInput(int FloorNumber);
record SpaceInput(string? RoomCode,string Name,string? SpaceType);
record BuildingInput(string Name);

record PanoramaLinkInput(int From,int To,double Yaw,double Pitch);
