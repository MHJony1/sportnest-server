const dns = require('node:dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);

const express = require('express');
const dotenv = require('dotenv');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const cors = require('cors');
const { createRemoteJWKSet, jwtVerify } = require('jose-cjs');

dotenv.config();

const uri = process.env.MONGODB_URI;
const port = process.env.PORT || 5000;
const app = express();

//middleware
app.use(cors());
app.use(express.json());

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

//verify JWT token

// Use connect method to connect to the server
async function run() {
  try {
    await client.connect();

    const db = client.db('sportnest');
    const facilitiesCollection = db.collection('facilities');
    const bookingsCollection = db.collection('bookings');

    // GET Route: get all-facilities data
    app.get('/facilities', async (req, res) => {
      const result = await facilitiesCollection.find().toArray();
      res.send(result);
    });

    //GET Route: get a single facility
    app.get('/facilities/:id', async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await facilitiesCollection.findOne(query);
      res.send(result);
    });

    //GET Route: get featured facilities(6 data get)
    app.get('/featured', async (req, res) => {
      const result = await facilitiesCollection.find().limit(6).toArray();
      res.send(result);
    });

    // GET Route: get manage-facilities data
    app.get('/manage-facilities', async (req, res) => {
      const email = req.query.email;
      const query = { owner_email: email };
      const myFacilities = await facilitiesCollection.find(query).toArray();
      res.send(myFacilities);
    });

    //POST Route: add a new facility
    app.post('/all-facilities', async (req, res) => {
      const facilityData = req.body;
      console.log(facilityData);
      const result = await facilitiesCollection.insertOne(facilityData);
      res.send(result);
    });

    // 1. PATCH Route: Update a specific facility
    app.patch('/facilities/:id', async (req, res) => {
      try {
        const id = req.params.id;
        const facilityUpdateData = req.body;

        if (!ObjectId.isValid(id)) {
          return res.status(400).send({
            success: false,
            message: 'Invalid Hexadecimal ID Format Passed',
          });
        }

        if (
          !facilityUpdateData ||
          Object.keys(facilityUpdateData).length === 0
        ) {
          return res.status(400).send({
            success: false,
            message: 'Intercepted: Empty modification block dropped',
          });
        }

        const cleanUpdateData = { ...facilityUpdateData };
        delete cleanUpdateData._id;

        const query = { _id: new ObjectId(id) };
        const updateDoc = { $set: cleanUpdateData };

        const result = await facilitiesCollection.updateOne(query, updateDoc);
        res.status(200).send(result);
      } catch (error) {
        console.error('Operational update layer error:', error);
        res.status(500).send({
          success: false,
          message: 'Internal Server Error occurred during modification',
        });
      }
    });

    // 2. DELETE Route: Delete a specific facility completely secure
    app.delete('/facilities/:id', async (req, res) => {
      try {
        const id = req.params.id;

        if (!ObjectId.isValid(id)) {
          return res.status(400).send({
            success: false,
            message: 'Invalid Hexadecimal ID Format Passed',
          });
        }

        const query = { _id: new ObjectId(id) };
        const result = await facilitiesCollection.deleteOne(query);
        res.status(200).send(result);
      } catch (error) {
        console.error('Operational deletion layer error:', error);
        res.status(500).send({
          success: false,
          message: 'Internal Server Error occurred during termination',
        });
      }
    });

    // 1. POST Route: Add a secure new arena booking
    app.post('/bookings', async (req, res) => {
      try {
        const bookingData = req.body;

        if (!bookingData || Object.keys(bookingData).length === 0) {
          return res
            .status(400)
            .send({
              success: false,
              message: 'Intercepted: Empty booking schema dropped',
            });
        }

        console.log('Processing incoming booking packet:', bookingData);

        const result = await bookingsCollection.insertOne(bookingData);
        res.status(201).send(result);
      } catch (error) {
        console.error('Operational layer booking insertion error:', error);
        res
          .status(500)
          .send({
            success: false,
            message: 'Failed to allocate slot inside repository',
          });
      }
    });

    // 2. GET Route: Fetch dynamic or user-specific bookings
    app.get('/bookings', async (req, res) => {
      try {
        const email = req.query.email;

        if (email) {
          query = { userEmail: email };
        }

        const result = await bookingsCollection.find(query).toArray();
        res.status(200).send(result);
      } catch (error) {
        console.error('Operational booking fetch layer error:', error);
        res
          .status(500)
          .send({
            success: false,
            message: 'Internal server data retrieval error',
          });
      }
    });

    // 3. DELETE Route: Terminate/Cancel an existing booking slot
    app.delete('/bookings/:id', async (req, res) => {
      try {
        const id = req.params.id;

        if (!ObjectId.isValid(id)) {
          return res
            .status(400)
            .send({
              success: false,
              message: 'Invalid Hexadecimal ID Format Passed',
            });
        }

        const query = { _id: new ObjectId(id) };
        const result = await bookingsCollection.deleteOne(query);
        res.status(200).send(result);
      } catch (error) {
        console.error('Operational booking cancellation layer error:', error);
        res
          .status(500)
          .send({
            success: false,
            message: 'Internal server error during booking cancellation',
          });
      }
    });



    

    //ping test
    await client.db('admin').command({ ping: 1 });
    console.log(
      'Pinged your deployment. You successfully connected to MongoDB!',
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

app.get('/', (req, res) => {
  res.send('SportNest Server is running fine!');
});

app.listen(port, () => {
  console.log(`Server is running on port: ${port}`);
});
